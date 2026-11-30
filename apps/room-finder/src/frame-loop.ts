/** What the frame loop needs from its host. All of it is injected. */
export interface FrameLoopDeps {
  requestFrame(cb: () => void): number;
  cancelFrame(handle: number): void;
  now(): number;
  onFrame(dtMs: number, nowMs: number): void;
}

export interface FrameLoop {
  start(): void;
  stop(): void;
  isRunning(): boolean;
}

/**
 * Frame loop with an injected scheduler and clock. The first frame after
 * `start` gets dtMs 0; later frames get the gap since the previous frame
 * (0 when the clock went backwards).
 *
 * If `onFrame` throws, the error propagates but the next frame is still
 * requested, so the loop never stays "running" without a pending frame.
 */
export function createFrameLoop(deps: FrameLoopDeps): FrameLoop {
  let running = false;
  let handle: number | null = null;
  let previous: number | null = null;

  function tick(): void {
    handle = null;
    if (!running) return;
    const nowMs = deps.now();
    const dtMs = previous === null ? 0 : Math.max(0, nowMs - previous);
    previous = nowMs;
    try {
      deps.onFrame(dtMs, nowMs);
    } finally {
      if (running && handle === null) handle = deps.requestFrame(tick);
    }
  }

  return {
    start(): void {
      if (running) return;
      running = true;
      previous = null;
      handle = deps.requestFrame(tick);
    },
    stop(): void {
      if (!running) return;
      running = false;
      if (handle !== null) {
        deps.cancelFrame(handle);
        handle = null;
      }
    },
    isRunning(): boolean {
      return running;
    },
  };
}
