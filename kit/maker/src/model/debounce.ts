// A debouncer with an injected Scheduler. The clock enters only through the
// Scheduler (main.ts and the UI layer give a real one, tests a fake one).

/** `after` runs `fn` once after `ms` milliseconds and returns a function that cancels it. */
export interface Scheduler {
  after(ms: number, fn: () => void): () => void;
}

/** Pause with no further change before the Check runs, in milliseconds. */
export const CHECK_DELAY_MS = 250;

/**
 * Runs `run` with the latest value once `delayMs` have passed with no new
 * `schedule` call. Every call restarts the wait.
 */
export class Debouncer<T> {
  private cancelPending: (() => void) | undefined;

  constructor(
    private readonly scheduler: Scheduler,
    private readonly run: (value: T) => void,
    private readonly delayMs: number = CHECK_DELAY_MS,
  ) {}

  /** True while a run is waiting. */
  get pending(): boolean {
    return this.cancelPending !== undefined;
  }

  schedule(value: T): void {
    this.cancel();
    let cancelled = false;
    const cancel = this.scheduler.after(this.delayMs, () => {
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
