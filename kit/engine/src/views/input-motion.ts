// Motion after the hand lets go. A map that stops dead when a drag ends, and
// jumps one step per notch of the wheel, feels stiff. Here are the two small
// pieces of arithmetic for the smoother way: the glide of the map after a
// drag is released while moving, and the easing of a zoom step over a few
// frames. Pure: no clock, no canvas. `input-binding.ts` runs them on frames.

/** A pointer position at a time. */
export interface MotionSample {
  x: number;
  y: number;
  timestampMs: number;
}

/** A speed across the screen, in CSS pixels per millisecond. */
export interface Velocity {
  vx: number;
  vy: number;
}

/** Only the last stretch of a drag says how fast the hand was when it let go. */
export const GLIDE_SAMPLE_MS = 100;

/** A release slower than this (CSS pixels per millisecond) does not glide. */
export const GLIDE_MIN_SPEED = 0.25;

/** A glide is never faster than this, however hard the flick. */
export const GLIDE_MAX_SPEED = 3.5;

/** The time in which the speed of a glide falls to about a third (1/e). */
export const GLIDE_TIME_MS = 280;

/** Below this speed the glide ends. */
export const GLIDE_STOP_SPEED = 0.02;

/** The time in which an eased zoom covers about two thirds of what is left. */
export const ZOOM_EASE_MS = 65;

/** What is left of an eased zoom (as a logarithm) below which the rest is applied at once. */
export const ZOOM_EASE_REST = 0.002;

/** A frame longer than this counts as this long, so a stalled page does not throw the map. */
export const MOTION_MAX_STEP_MS = 50;

/**
 * The speed of the pointer when it was released at `releaseMs`, from the
 * samples of the last `GLIDE_SAMPLE_MS` (or, on a page that draws slowly,
 * from the last two samples when the last is that fresh and they are at
 * most twice that far apart). Undefined when the samples are too
 * few or too close in time, when the pointer rested before the release, or
 * when it was slower than `GLIDE_MIN_SPEED`. Never faster than `GLIDE_MAX_SPEED`.
 */
export function releaseVelocity(samples: readonly MotionSample[], releaseMs: number): Velocity | undefined {
  let recent = samples.filter((s) => releaseMs - s.timestampMs <= GLIDE_SAMPLE_MS && s.timestampMs <= releaseMs);
  if (recent.length < 2) {
    // A page that draws slowly gets its pointer moves far apart. The last two
    // still tell the speed, when the last one is fresh and the two are not too far apart.
    const last = samples[samples.length - 1];
    const before = samples[samples.length - 2];
    if (last === undefined || before === undefined) return undefined;
    if (last.timestampMs > releaseMs || releaseMs - last.timestampMs > GLIDE_SAMPLE_MS) return undefined;
    if (last.timestampMs - before.timestampMs > 2 * GLIDE_SAMPLE_MS) return undefined;
    recent = [before, last];
  }
  const first = recent[0] as MotionSample;
  const last = recent[recent.length - 1] as MotionSample;
  const span = last.timestampMs - first.timestampMs;
  if (!(span > 0)) return undefined;
  let vx = (last.x - first.x) / span;
  let vy = (last.y - first.y) / span;
  const speed = Math.hypot(vx, vy);
  if (!Number.isFinite(speed) || speed < GLIDE_MIN_SPEED) return undefined;
  if (speed > GLIDE_MAX_SPEED) {
    vx *= GLIDE_MAX_SPEED / speed;
    vy *= GLIDE_MAX_SPEED / speed;
  }
  return { vx, vy };
}

/**
 * One frame of a glide: how far the map moves in `elapsedMs` and the speed
 * left afterwards. The speed falls evenly in time (by 1/e every
 * `GLIDE_TIME_MS`), so the distance is the same however the frames are cut.
 * `done` when the speed left is under `GLIDE_STOP_SPEED`.
 */
export function glideStep(velocity: Velocity, elapsedMs: number): { dx: number; dy: number; velocity: Velocity; done: boolean } {
  const dt = Math.min(MOTION_MAX_STEP_MS, Math.max(0, elapsedMs));
  const keep = Math.exp(-dt / GLIDE_TIME_MS);
  // The distance under a falling speed: v * T * (1 - e^(-dt/T)).
  const reach = GLIDE_TIME_MS * (1 - keep);
  const next = { vx: velocity.vx * keep, vy: velocity.vy * keep };
  return {
    dx: velocity.vx * reach,
    dy: velocity.vy * reach,
    velocity: next,
    done: Math.hypot(next.vx, next.vy) < GLIDE_STOP_SPEED,
  };
}

/**
 * One frame of an eased zoom. `remaining` is the natural logarithm of the
 * zoom factor still to apply. Gives the factor for this frame and what is
 * left; the factors of all frames multiply to the whole factor exactly.
 */
export function zoomStep(remaining: number, elapsedMs: number): { factor: number; remaining: number } {
  if (!Number.isFinite(remaining) || remaining === 0) return { factor: 1, remaining: 0 };
  const dt = Math.min(MOTION_MAX_STEP_MS, Math.max(0, elapsedMs));
  let step = remaining * (1 - Math.exp(-dt / ZOOM_EASE_MS));
  if (Math.abs(remaining - step) < ZOOM_EASE_REST) step = remaining;
  return { factor: Math.exp(step), remaining: remaining - step };
}
