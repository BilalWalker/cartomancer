// A debouncer with an injected Scheduler. The clock enters only through the
// Scheduler (main.ts and the UI layer give a real one, tests a fake one).

/** `after` runs `fn` once after `ms` milliseconds and returns a function that cancels it. */
export interface Scheduler {
  after(ms: number, fn: () => void): () => void;
}

/** Pause with no further change before the Check runs, in milliseconds. */
export const CHECK_DELAY_MS = 250;

/** Roads from which the Check waits longer. */
export const LARGE_MAP_ROADS = 1000;

/** Pause before the Check on a map of `LARGE_MAP_ROADS` roads or more. */
export const CHECK_DELAY_LARGE_MS = 600;

/** The quiet period before the Check: 250 ms under 1,000 roads, 600 ms from 1,000. */
export function checkWaitMs(doc: { readonly roads: readonly unknown[] }): number {
  return doc.roads.length >= LARGE_MAP_ROADS ? CHECK_DELAY_LARGE_MS : CHECK_DELAY_MS;
}

/**
 * Runs `run` with the latest value once the delay has passed with no new
 * `schedule` call. Every call restarts the wait. The delay is a number, or a
 * function of the value, chosen at each `schedule` call.
 */
export class Debouncer<T> {
  private cancelPending: (() => void) | undefined;

  constructor(
    private readonly scheduler: Scheduler,
    private readonly run: (value: T) => void,
    private readonly delayMs: number | ((value: T) => number) = CHECK_DELAY_MS,
  ) {}

  /** True while a run is waiting. */
  get pending(): boolean {
    return this.cancelPending !== undefined;
  }

  schedule(value: T): void {
    this.cancel();
    let cancelled = false;
    const ms = typeof this.delayMs === "function" ? this.delayMs(value) : this.delayMs;
    const cancel = this.scheduler.after(ms, () => {
      if (cancelled) return;
      this.cancelPending = undefined;
      this.run(value);
    });
    this.cancelPending = () => {
      cancelled = true;
      cancel();
    };
  }

  /** Drops the waiting run, if any. */
  cancel(): void {
    const cancel = this.cancelPending;
    this.cancelPending = undefined;
    if (cancel) cancel();
  }
}
