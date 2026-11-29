/** Length of one physics step in milliseconds (1/60 s). */
export const STEP_MS = 1000 / 60;

/** Longest frame time that is accepted; longer frames are cut to this. */
export const MAX_FRAME_MS = 100;

const EPSILON_MS = 1e-9;

/**
 * Fixed-step accumulator. Pure: it never reads a clock, the caller passes
 * the frame time. The remainder below one step is kept for the next frame.
 */
export class FixedStepper {
  private carry = 0;

  get carryMs(): number {
    return this.carry;
  }

  /** Returns the step sizes (each exactly STEP_MS) to run for this frame. */
  advance(frameMs: number): number[] {
    const frame = Number.isFinite(frameMs) ? Math.min(Math.max(frameMs, 0), MAX_FRAME_MS) : 0;
    this.carry += frame;
    const steps: number[] = [];
    // The epsilon absorbs float error, so exactly 6 steps fit in 100 ms.
    while (this.carry >= STEP_MS - EPSILON_MS) {
      this.carry = Math.max(0, this.carry - STEP_MS);
      steps.push(STEP_MS);
    }
    return steps;
  }

  reset(): void {
    this.carry = 0;
  }
}
