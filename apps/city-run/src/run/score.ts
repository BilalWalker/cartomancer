/** Par time and score. Pure functions. */

/** Par driving speed in world units per second. */
export const PAR_SPEED = 40;

/** Par time in milliseconds for a route of the given length. */
export function parMs(routeLengthUnits: number): number {
  if (!Number.isFinite(routeLengthUnits) || routeLengthUnits < 0) return 0;
  return (routeLengthUnits / PAR_SPEED) * 1000;
}

/** The highest score a run can get. */
export const TOP_SCORE = 1000;

/** Whole-number score from 0 to 1000; meeting par or better gives 1000. */
export function score(elapsedMs: number, parMsValue: number): number {
  if (!Number.isFinite(elapsedMs) || !Number.isFinite(parMsValue)) return 0;
  if (parMsValue < 0) return 0;
  const raw = Math.round((TOP_SCORE * parMsValue) / Math.max(elapsedMs, 1));
  return Math.max(0, Math.min(TOP_SCORE, raw));
}
