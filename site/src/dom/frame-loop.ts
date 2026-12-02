/** What the frame loop needs from its host. Defaults use the browser. */
export interface FrameLoopDeps {
  requestFrame?(cb: () => void): number;
  cancelFrame?(handle: number): void;
  now?(): number;
  onFrame(dtMs: number, nowMs: number): void;
}

export interface FrameLoop {
  start(): void;
  stop(): void;
  isRunning(): boolean;
}

/**
 * Frame loop. With the defaults it reads the browser clock, so this file and
 * main.ts are the only files that may read it. The first frame after `start`
 * gets dtMs 0; a clock that goes backwards gives 0.
 */
export function createFrameLoop(deps: FrameLoopDeps): FrameLoop {
  const request = deps.requestFrame ?? ((cb: () => void) => requestAnimationFrame(() => cb()));
  const cancel = deps.cancelFrame ?? ((h: number) => cancelAnimationFrame(h));
  const now = deps.now ?? (() => performance.now());
  let running = false;
  let handle: number | null = null;
  let previous: number | null = null;

  function tick(): void {
    handle = null;
    if (!running) return;
    const nowMs = now();
    const dtMs = previous === null ? 0 : Math.max(0, nowMs - previous);
    previous = nowMs;
    try {
      deps.onFrame(dtMs, nowMs);
    } finally {
      if (running && handle === null) handle = request(tick);
    }
  }

  return {
    start(): void {
      if (running) return;
      running = true;
      previous = null;
      handle = request(tick);
    },
    stop(): void {
      if (!running) return;
      running = false;
      if (handle !== null) {
        cancel(handle);
        handle = null;
      }
    },
    isRunning(): boolean {
      return running;
    },
  };
}
