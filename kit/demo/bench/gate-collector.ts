// Page-side collector of the Gate. `installGateCollector` runs in the browser
// before any page script (Playwright addInitScript serialises it, so it must
// not use anything outside its own body). It
//  - wraps requestAnimationFrame and the 2D contexts, so that an animation-frame
//    callback in which exactly one canvas was drawn on counts as a drawn frame of
//    that View; the interval before such a frame (time since the previous
//    animation frame of the page) is recorded while recording is on;
//  - records the world-to-canvas matrix of the Full_Map (the transform after the
//    camera's zoom and centre translate), so that the Gate can click a place marker;
//  - counts the pixels of one exact colour on a canvas (the route line colour).

export interface GateViewSample {
  drawn: number;
  /** Interval in ms between the drawn frame and the animation frame before it. */
  gaps: number[];
}

export interface GateMatrix {
  a: number;
  d: number;
  e: number;
  f: number;
}

export interface GateApi {
  start(): void;
  stop(): Record<string, GateViewSample>;
  matrix(id: string): GateMatrix | null;
  routePixels(id: string, r: number, g: number, b: number): number;
  waitFrames(count: number): Promise<void>;
  layout(ids: string[]): { innerWidth: number; documentWidth: number; bodyWidth: number; canvasWidths: Record<string, number> };
  pixelRatio(id: string): number;
}

export function installGateCollector(): void {
  type Ctx = CanvasRenderingContext2D;
  const win = window as unknown as Record<string, unknown>;
  const nativeRaf = window.requestAnimationFrame.bind(window);
  const state = {
    recording: false,
    data: {} as Record<string, { drawn: number; gaps: number[] }>,
    matrices: {} as Record<string, { a: number; d: number; e: number; f: number }>,
    pendingZoom: {} as Record<string, boolean>,
    matrixAt: {} as Record<string, number>,
    callbackIndex: 0,
    inCallback: false,
    touched: new Map<string, number>(),
    frameStamp: undefined as number | undefined,
    previousFrameStamp: undefined as number | undefined,
  };

  const proxies = new WeakMap<Ctx, Ctx>();
  const originalGetContext = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, ...args: unknown[]) {
    const ctx = (originalGetContext as (...a: unknown[]) => unknown).apply(this, args) as Ctx | null;
    if (args[0] !== "2d" || ctx === null) return ctx;
    const known = proxies.get(ctx);
    if (known !== undefined) return known;
    const id = this.id;
    const wrappers = new Map<PropertyKey, unknown>();
    const proxy = new Proxy(ctx, {
      get(target, prop) {
        const value = Reflect.get(target, prop, target) as unknown;
        if (typeof value !== "function") return value;
        let wrapper = wrappers.get(prop);
        if (wrapper === undefined) {
          wrapper = (...a: unknown[]): unknown => {
            const result = (value as (...x: unknown[]) => unknown).apply(target, a);
            if (state.inCallback) state.touched.set(id, (state.touched.get(id) ?? 0) + 1);
            if (prop === "scale" && a[0] === a[1]) {
              state.pendingZoom[id] = true;
            } else if (prop === "translate" && state.pendingZoom[id] === true) {
              state.pendingZoom[id] = false;
              // Only the first zoom-then-translate of a callback is the camera.
              if (state.matrixAt[id] !== state.callbackIndex) {
                state.matrixAt[id] = state.callbackIndex;
                const m = target.getTransform();
                state.matrices[id] = { a: m.a, d: m.d, e: m.e, f: m.f };
              }
            } else if (prop !== "translate") {
              state.pendingZoom[id] = false;
            }
            return result;
          };
          wrappers.set(prop, wrapper);
        }
        return wrapper;
      },
      set(target, prop, value) {
        Reflect.set(target, prop, value, target);
        return true;
      },
    });
    proxies.set(ctx, proxy);
    return proxy;
  } as typeof HTMLCanvasElement.prototype.getContext;

  window.requestAnimationFrame = (callback: FrameRequestCallback): number =>
    nativeRaf((timestamp) => {
      if (timestamp !== state.frameStamp) {
        state.previousFrameStamp = state.frameStamp;
        state.frameStamp = timestamp;
      }
      state.touched.clear();
      state.callbackIndex++;
      state.inCallback = true;
      try {
        callback(timestamp);
      } finally {
        state.inCallback = false;
        if (state.recording && state.touched.size === 1) {
          const id = [...state.touched.keys()][0]!;
          const bucket = (state.data[id] ??= { drawn: 0, gaps: [] });
          bucket.drawn++;
          if (state.previousFrameStamp !== undefined) bucket.gaps.push(timestamp - state.previousFrameStamp);
        }
      }
    });

  const api: GateApi = {
    start() {
      state.data = {};
      state.recording = true;
    },
    stop() {
      state.recording = false;
      return state.data;
    },
    matrix(id) {
      return state.matrices[id] ?? null;
    },
    routePixels(id, r, g, b) {
      const canvas = document.getElementById(id) as HTMLCanvasElement;
      const ctx = canvas.getContext("2d") as Ctx;
      const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
      let count = 0;
      for (let i = 0; i < pixels.length; i += 4) {
        if (pixels[i] === r && pixels[i + 1] === g && pixels[i + 2] === b && pixels[i + 3] === 255) count++;
      }
      return count;
    },
    waitFrames(count) {
      return new Promise((resolve) => {
        let left = count;
        const tick = (): void => {
          if (--left <= 0) resolve();
          else nativeRaf(tick);
        };
        nativeRaf(tick);
      });
    },
    layout(ids) {
      const canvasWidths: Record<string, number> = {};
      for (const id of ids) canvasWidths[id] = (document.getElementById(id) as HTMLElement).getBoundingClientRect().width;
      return {
        innerWidth: window.innerWidth,
        documentWidth: document.documentElement.scrollWidth,
        bodyWidth: document.body.scrollWidth,
        canvasWidths,
      };
    },
    pixelRatio(id) {
      const canvas = document.getElementById(id) as HTMLCanvasElement;
      return canvas.width / canvas.clientWidth;
    },
  };
  win.__gate = api;
}
