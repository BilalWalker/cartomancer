// Stand-ins for drawing, used by the editor view tests: a recording
// `Surface` (the kit's `CanvasInterface` plus `resize`), and a fake canvas
// element with a recording 2D context for the DOM layer.

import type { ResizeResult, ViewError } from "@kit/index.js";
import type { CanvasLike } from "@kit/index.js";
import type { EditorCanvasElement, Surface } from "../src/ui/editor-view.js";

export interface Call {
  op: string;
  args: unknown[];
}

/** A `Surface` that stores every call. `resizeResult` can be set to a ViewError. */
export class FakeSurface implements Surface {
  readonly calls: Call[] = [];
  resizes: Array<[number, number, number]> = [];
  resizeResult: ResizeResult | ViewError | undefined;

  private record(op: string, args: unknown[]): void {
    this.calls.push({ op, args });
  }

  /** Calls of one operation. */
  of(op: string): Call[] {
    return this.calls.filter((c) => c.op === op);
  }

  clear(): void {
    this.calls.length = 0;
  }

  resize(cssWidth: number, cssHeight: number, pixelRatio: number): ResizeResult | ViewError {
    this.resizes.push([cssWidth, cssHeight, pixelRatio]);
    return (
      this.resizeResult ?? { pixelRatio, pixelWidth: cssWidth * pixelRatio, pixelHeight: cssHeight * pixelRatio, notices: [] }
    );
  }
  getPixelRatio(): number {
    return 1;
  }
  createLayer(): ViewError {
    return { message: "The fake surface makes no layers." } as ViewError;
  }
  save(): void {
    this.record("save", []);
  }
  restore(): void {
    this.record("restore", []);
  }
  translate(x: number, y: number): void {
    this.record("translate", [x, y]);
  }
  rotate(r: number): void {
    this.record("rotate", [r]);
  }
  scale(x: number, y: number): void {
    this.record("scale", [x, y]);
  }
  beginPath(): void {
    this.record("beginPath", []);
  }
  moveTo(x: number, y: number): void {
    this.record("moveTo", [x, y]);
  }
  lineTo(x: number, y: number): void {
    this.record("lineTo", [x, y]);
  }
  arc(x: number, y: number, r: number, a: number, b: number): void {
    this.record("arc", [x, y, r, a, b]);
  }
  closePath(): void {
    this.record("closePath", []);
  }
  fill(): void {
    this.record("fill", []);
  }
  stroke(): void {
    this.record("stroke", []);
  }
  clip(): void {
    this.record("clip", []);
  }
  setFillColor(c: string): void {
    this.record("setFillColor", [c]);
  }
  setStrokeColor(c: string): void {
    this.record("setStrokeColor", [c]);
  }
  setLineWidth(w: number): void {
    this.record("setLineWidth", [w]);
  }
  setLineJoin(j: string): void {
    this.record("setLineJoin", [j]);
  }
  setLineCap(c: string): void {
    this.record("setLineCap", [c]);
  }
  setLineDash(s: number[]): void {
    this.record("setLineDash", [s]);
  }
  setGlobalAlpha(a: number): void {
    this.record("setGlobalAlpha", [a]);
  }
  drawText(text: string, x: number, y: number, font: string, align: string): void {
    this.record("drawText", [text, x, y, font, align]);
  }
  measureText(text: string): { width: number; height: number } {
    return { width: text.length * 6, height: 12 };
  }
  drawImage(): void {
    this.record("drawImage", []);
  }
}

type Listener = (event: never) => void;

/** A canvas element with a recording 2D context, settable size and listeners that tests can fire. */
export class FakeCanvasElement implements EditorCanvasElement {
  width = 0;
  height = 0;
  clientWidth = 0;
  clientHeight = 0;
  tabIndex = 0;
  readonly ctxCalls: string[] = [];
  readonly listeners = new Map<string, Listener[]>();
  readonly captured = new Set<number>();

  private readonly ctx: Record<string, unknown>;

  constructor() {
    const calls = this.ctxCalls;
    const store: Record<string, unknown> = {};
    this.ctx = new Proxy(store, {
      get(target, key: string) {
        if (key in target) return target[key];
        if (key === "measureText") return () => ({ width: 0 });
        return (): void => {
          calls.push(key);
        };
      },
      set(target, key: string, value) {
        target[key] = value;
        return true;
      },
    });
  }

  getContext(): ReturnType<CanvasLike["getContext"]> {
    return this.ctx as never;
  }
  getBoundingClientRect(): { left: number; top: number } {
    return { left: 0, top: 0 };
  }
  setPointerCapture(id: number): void {
    this.captured.add(id);
  }
  releasePointerCapture(id: number): void {
    this.captured.delete(id);
  }
  addEventListener(type: string, listener: Listener): void {
    this.listeners.set(type, [...(this.listeners.get(type) ?? []), listener]);
  }
  removeEventListener(type: string, listener: Listener): void {
    this.listeners.set(
      type,
      (this.listeners.get(type) ?? []).filter((l) => l !== listener),
    );
  }

  /** Fires an event at the listeners of `type`; returns whether `preventDefault` was called. */
  fire(type: string, event: Record<string, unknown> = {}): boolean {
    let prevented = false;
    const full = { ...event, preventDefault: () => (prevented = true) };
    for (const l of this.listeners.get(type) ?? []) (l as (e: unknown) => void)(full);
    return prevented;
  }
}

/** Frames that run only when the test says so. */
export class FakeFrames {
  private next = 1;
  private readonly waiting = new Map<number, (timeMs: number) => void>();

  requestFrame(fn: (timeMs: number) => void): () => void {
    const id = this.next++;
    this.waiting.set(id, fn);
    return () => void this.waiting.delete(id);
  }

  get count(): number {
    return this.waiting.size;
  }

  /** Runs every waiting frame once. */
  run(timeMs = 0): void {
    const frames = [...this.waiting.values()];
    this.waiting.clear();
    for (const f of frames) f(timeMs);
  }
}
