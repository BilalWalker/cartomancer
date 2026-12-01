// The page's clock, animation frames and timers, in one place. Pure_Code under
// `src/model/` reads no clock; it is given a `Scheduler` (from here) instead.
// Tests give fakes with the same shapes.

import type { Scheduler } from "../model/debounce.js";

/** Asks for one call before the next paint. The result cancels the request. */
export interface FrameScheduler {
  requestFrame(fn: (timeMs: number) => void): () => void;
}

/** Everything the page needs from time: timers, frames and a clock reading. */
export interface PageScheduler extends Scheduler, FrameScheduler {
  /** Milliseconds since the page started. */
  now(): number;
}

/** The parts of `window` that `browserScheduler` uses. */
export interface TimeWindow {
  requestAnimationFrame(fn: (timeMs: number) => void): number;
  cancelAnimationFrame(handle: number): void;
  setTimeout(fn: () => void, ms: number): number;
  clearTimeout(handle: number): void;
  performance: { now(): number };
}

export function browserScheduler(win: TimeWindow): PageScheduler {
  return {
    after(ms, fn) {
      const handle = win.setTimeout(fn, ms);
      return () => win.clearTimeout(handle);
    },
    requestFrame(fn) {
      const handle = win.requestAnimationFrame(fn);
      return () => win.cancelAnimationFrame(handle);
    },
    now: () => win.performance.now(),
  };
}

/**
 * Dirty-flag redraw: any number of `markDirty` calls before the next frame
 * give one `draw` call, in one animation frame. Nothing is drawn while
 * nothing changed.
 */
export class RedrawLoop {
  private dirty = false;
  private cancelFrame: (() => void) | undefined;

  constructor(
    private readonly frames: FrameScheduler,
    private readonly draw: (timeMs: number) => void,
  ) {}

  /** True while a frame is requested and not yet run. */
  get pending(): boolean {
    return this.cancelFrame !== undefined;
  }

  markDirty(): void {
    this.dirty = true;
    if (this.cancelFrame !== undefined) return;
    this.cancelFrame = this.frames.requestFrame((timeMs) => {
      this.cancelFrame = undefined;
      if (!this.dirty) return;
      this.dirty = false;
      this.draw(timeMs);
    });
  }

  /** Drops the requested frame, if any. */
  dispose(): void {
    const cancel = this.cancelFrame;
    this.cancelFrame = undefined;
    this.dirty = false;
    if (cancel !== undefined) cancel();
  }
}
