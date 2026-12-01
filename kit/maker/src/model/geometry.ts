// Plain geometry for the editor. Pure functions on {x, y} points.

import type { Pt } from "./types.js";

/** A point is "on" a segment when its distance to it is below EPS. */
export const EPS = 0.01;

export function distance(a: Pt, b: Pt): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export interface Projection {
  point: Pt;
  /** Position along the segment, 0 at a, 1 at b. */
  t: number;
  /** Distance from the input point to `point`. */
  distance: number;
}

/** The nearest point of segment a-b to p. A zero-length segment gives a. */
export function projectToSegment(p: Pt, a: Pt, b: Pt): Projection {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  let t = 0;
  if (len2 > 0) {
    t = ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2;
    t = Math.min(1, Math.max(0, t));
  }
  const point = t === 0 ? { x: a.x, y: a.y } : t === 1 ? { x: b.x, y: b.y } : { x: a.x + t * dx, y: a.y + t * dy };
  return { point, t, distance: distance(p, point) };
}

export function onSegment(p: Pt, a: Pt, b: Pt, eps: number = EPS): boolean {
  return projectToSegment(p, a, b).distance < eps;
}

/**
 * The point where the open segments a-b and c-d cross, or null. Parallel
 * segments, touching ends and crossings within EPS of any of the four
 * ends are not crossings (those are junctions or touches).
 */
export function segmentCrossing(a: Pt, b: Pt, c: Pt, d: Pt): Pt | null {
  const rx = b.x - a.x;
  const ry = b.y - a.y;
  const sx = d.x - c.x;
  const sy = d.y - c.y;
  const den = rx * sy - ry * sx;
  if (Math.abs(den) < 1e-12) return null;
  const qx = c.x - a.x;
  const qy = c.y - a.y;
  const t = (qx * sy - qy * sx) / den;
  const u = (qx * ry - qy * rx) / den;
  if (!(t > 0 && t < 1 && u > 0 && u < 1)) return null;
  const point = { x: a.x + t * rx, y: a.y + t * ry };
  for (const end of [a, b, c, d]) {
    if (distance(point, end) <= EPS) return null;
  }
  return point;
}
