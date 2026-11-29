// Pure helpers of the Gate (Requirement 20). No browser, so they run in Node
// under the default suite. They set no pass or fail threshold on frame times.

/** A frame interval longer than this many milliseconds is reported as slow. */
export const SLOW_FRAME_MS = 50;

/** A step of the Gate failed; the message is the plain reason. */
export class StepFailure extends Error {
  readonly step: string;
  constructor(step: string, reason: string) {
    super(`${step} failed: ${reason}`);
    this.name = "StepFailure";
    this.step = step;
  }
}

export interface Point {
  x: number;
  y: number;
}

/** How many intervals are longer than `limitMs`. */
export function countSlowIntervals(intervalsMs: readonly number[], limitMs: number = SLOW_FRAME_MS): number {
  let count = 0;
  for (const value of intervalsMs) if (value > limitMs) count++;
  return count;
}

export function polylineLength(points: readonly Point[]): number {
  let total = 0;
  for (let i = 1; i < points.length; i++) total += Math.hypot(points[i]!.x - points[i - 1]!.x, points[i]!.y - points[i - 1]!.y);
  return total;
}

/** The point `distance` along the chain; the last point when the chain is shorter. */
export function pointAlong(points: readonly Point[], distance: number): Point | undefined {
  const first = points[0];
  if (first === undefined) return undefined;
  let left = Math.max(0, distance);
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]!;
    const b = points[i]!;
    const length = Math.hypot(b.x - a.x, b.y - a.y);
    if (left <= length && length > 0) {
      const t = left / length;
      return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
    }
    left -= length;
  }
  const last = points[points.length - 1]!;
  return { x: last.x, y: last.y };
}

/** Distance from `p` to the nearest point of the chain; Infinity for an empty chain. */
export function distanceToPolyline(p: Point, points: readonly Point[]): number {
  if (points.length === 0) return Infinity;
  if (points.length === 1) return Math.hypot(p.x - points[0]!.x, p.y - points[0]!.y);
  let best = Infinity;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]!;
    const b = points[i]!;
    const abx = b.x - a.x;
    const aby = b.y - a.y;
    const lengthSquared = abx * abx + aby * aby;
    const t = lengthSquared === 0 ? 0 : Math.min(1, Math.max(0, ((p.x - a.x) * abx + (p.y - a.y) * aby) / lengthSquared));
    best = Math.min(best, Math.hypot(p.x - (a.x + abx * t), p.y - (a.y + aby * t)));
  }
  return best;
}

export type ArrowKey = "ArrowLeft" | "ArrowRight" | "ArrowUp" | "ArrowDown";

/**
 * The arrow keys that move the player toward (dx, dy), in 8 directions. A key
 * is held when its component is at least sin(22.5 degrees) of the length.
 * No key for a vector shorter than `minLength`.
 */
export function arrowKeysToward(dx: number, dy: number, minLength: number = 0.5): ArrowKey[] {
  const length = Math.hypot(dx, dy);
  if (!(length >= minLength)) return [];
  const limit = Math.sin(Math.PI / 8) * length;
  const keys: ArrowKey[] = [];
  if (dx >= limit) keys.push("ArrowRight");
  else if (dx <= -limit) keys.push("ArrowLeft");
  if (dy >= limit) keys.push("ArrowDown");
  else if (dy <= -limit) keys.push("ArrowUp");
  return keys;
}

/** The one arrow key that moves most nearly at a right angle to the direction (dx, dy). */
export function perpendicularKey(dx: number, dy: number): ArrowKey {
  const nx = -dy;
  const ny = dx;
  if (Math.abs(nx) >= Math.abs(ny)) return nx >= 0 ? "ArrowRight" : "ArrowLeft";
  return ny >= 0 ? "ArrowDown" : "ArrowUp";
}

/** The world-to-canvas matrix of a canvas frame, in device pixels (a and d scale, e and f move). */
export interface DeviceMatrix {
  a: number;
  d: number;
  e: number;
  f: number;
}

/** CSS pixel position on the canvas of a world point; `ratio` is device pixels per CSS pixel. */
export function worldToCss(matrix: DeviceMatrix, ratio: number, world: Point): Point {
  return { x: (matrix.a * world.x + matrix.e) / ratio, y: (matrix.d * world.y + matrix.f) / ratio };
}

export interface PlaceCandidate {
  id: string;
  /** World position. */
  x: number;
  y: number;
  /** Position on the Full_Map canvas, in CSS pixels. */
  screen: Point;
}

export interface ChooseOptions {
  width: number;
  height: number;
  /** The marker must be at least this far inside every canvas edge. */
  edgePx: number;
  /** The marker must be at least this far from every other marker. */
  minGapPx: number;
  /** The place must be at least this far from the start, in world units. */
  minWorldDistance: number;
}

/**
 * A place that a click on its marker hits without hitting another marker: the
 * nearest to the start in world units among those that are inside the canvas,
 * isolated and far enough. Undefined when none fits.
 */
export function chooseDestination(
  candidates: readonly PlaceCandidate[],
  start: Point,
  options: ChooseOptions,
): PlaceCandidate | undefined {
  let best: PlaceCandidate | undefined;
  let bestDistance = Infinity;
  for (const c of candidates) {
    const inside =
      c.screen.x >= options.edgePx &&
      c.screen.x <= options.width - options.edgePx &&
      c.screen.y >= options.edgePx &&
      c.screen.y <= options.height - options.edgePx;
    if (!inside) continue;
    const isolated = candidates.every(
      (o) => o === c || Math.hypot(o.screen.x - c.screen.x, o.screen.y - c.screen.y) >= options.minGapPx,
    );
    if (!isolated) continue;
    const distance = Math.hypot(c.x - start.x, c.y - start.y);
    if (distance < options.minWorldDistance) continue;
    if (distance < bestDistance) {
      best = c;
      bestDistance = distance;
    }
  }
  return best;
}
