// Smooth curves through hand-placed points, and small polyline helpers.
// Pure geometry: no kit import, no clock, no random numbers.

export interface Point2 {
  x: number;
  y: number;
}

export function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

export function distance(a: Point2, b: Point2): number {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

/** Length of a polyline. */
export function lengthOf(points: readonly Point2[]): number {
  let total = 0;
  for (let i = 1; i < points.length; i += 1) total += distance(points[i - 1] as Point2, points[i] as Point2);
  return total;
}

function catmull(p0: Point2, p1: Point2, p2: Point2, p3: Point2, t: number): Point2 {
  const t2 = t * t;
  const t3 = t2 * t;
  return {
    x: 0.5 * (2 * p1.x + (p2.x - p0.x) * t + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 + (3 * p1.x - p0.x - 3 * p2.x + p3.x) * t3),
    y: 0.5 * (2 * p1.y + (p2.y - p0.y) * t + (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 + (3 * p1.y - p0.y - 3 * p2.y + p3.y) * t3),
  };
}

/**
 * A smooth line through the given points (Catmull-Rom), as a dense polyline
 * with a point about every `step` units. An open line starts and ends on its
 * first and last point; a closed one returns to its first point, which is
 * then repeated at the end.
 */
export function smooth(points: readonly Point2[], step: number, closed = false): Point2[] {
  const n = points.length;
  if (n < 2) return points.map((p) => ({ ...p }));
  const at = (i: number): Point2 =>
    closed ? (points[((i % n) + n) % n] as Point2) : (points[Math.min(n - 1, Math.max(0, i))] as Point2);
  const spans = closed ? n : n - 1;
  const out: Point2[] = [{ ...(points[0] as Point2) }];
  for (let i = 0; i < spans; i += 1) {
    const p1 = at(i);
    const p2 = at(i + 1);
    const pieces = Math.max(1, Math.ceil(distance(p1, p2) / step));
    for (let k = 1; k <= pieces; k += 1) out.push(catmull(at(i - 1), p1, p2, at(i + 2), k / pieces));
  }
  return out;
}

/** The point at arc length `s` along a polyline, and the direction of travel there. */
export function pointAlong(points: readonly Point2[], s: number): { x: number; y: number; angle: number } {
  let left = Math.max(0, s);
  for (let i = 1; i < points.length; i += 1) {
    const a = points[i - 1] as Point2;
    const b = points[i] as Point2;
    const d = distance(a, b);
    if (left <= d || i === points.length - 1) {
      const t = d === 0 ? 0 : Math.min(1, left / d);
      return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, angle: Math.atan2(b.y - a.y, b.x - a.x) };
    }
    left -= d;
  }
  const only = points[0] as Point2;
  return { x: only.x, y: only.y, angle: 0 };
}

/** Sum of the direction changes along a polyline, in degrees. */
export function totalTurn(points: readonly Point2[]): number {
  let sum = 0;
  for (let i = 2; i < points.length; i += 1) {
    const a = points[i - 2] as Point2;
    const b = points[i - 1] as Point2;
    const c = points[i] as Point2;
    let d = Math.atan2(c.y - b.y, c.x - b.x) - Math.atan2(b.y - a.y, b.x - a.x);
    while (d > Math.PI) d -= 2 * Math.PI;
    while (d < -Math.PI) d += 2 * Math.PI;
    sum += Math.abs(d);
  }
  return (sum * 180) / Math.PI;
}

export function pointInPolygon(p: Point2, polygon: readonly Point2[]): boolean {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i, i += 1) {
    const a = polygon[i] as Point2;
    const b = polygon[j] as Point2;
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

export function pointSegmentDistance(p: Point2, a: Point2, b: Point2): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  const t = len2 === 0 ? 0 : Math.min(1, Math.max(0, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2));
  return Math.hypot(p.x - (a.x + dx * t), p.y - (a.y + dy * t));
}

/** Smallest distance from a point to the outline of a closed polygon. */
export function distanceToOutline(p: Point2, polygon: readonly Point2[]): number {
  let best = Infinity;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i, i += 1) {
    best = Math.min(best, pointSegmentDistance(p, polygon[j] as Point2, polygon[i] as Point2));
  }
  return best;
}

/**
 * A band of the given width around a centre line, as one closed polygon:
 * down the left side, back up the right side.
 */
export function ribbon(centre: readonly Point2[], width: number): Point2[] {
  const left: Point2[] = [];
  const right: Point2[] = [];
  const half = width / 2;
  for (let i = 0; i < centre.length; i += 1) {
    const before = centre[Math.max(0, i - 1)] as Point2;
    const after = centre[Math.min(centre.length - 1, i + 1)] as Point2;
    const len = distance(before, after) || 1;
    const nx = -(after.y - before.y) / len;
    const ny = (after.x - before.x) / len;
    const p = centre[i] as Point2;
    left.push({ x: round1(p.x + nx * half), y: round1(p.y + ny * half) });
    right.push({ x: round1(p.x - nx * half), y: round1(p.y - ny * half) });
  }
  return [...left, ...right.reverse()];
}
