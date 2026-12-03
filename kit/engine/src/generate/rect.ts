// Footprints of blocks: a rectangle turned by any angle, and how far it is
// from a line or whether it meets a polygon. The checks move the line or
// the polygon into the part's own frame, where its footprint is upright.

/** One part of a building, shaped like a block prop of the map file. */
export interface BuildingPart {
  id: string;
  kind: "building" | "house" | "tower";
  x: number;
  y: number;
  width: number;
  height: number;
  rotationDegrees: number;
  blockHeight: number;
  /** The roof colour and the wall colour, where the map gives its buildings their own. */
  color?: string;
  sideColor?: string;
}

export interface Point2 {
  x: number;
  y: number;
}

interface Rect {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

function pointInRect(p: Point2, r: Rect): boolean {
  return p.x >= r.minX && p.x <= r.maxX && p.y >= r.minY && p.y <= r.maxY;
}

function pointInPolygon(p: Point2, polygon: readonly Point2[]): boolean {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i, i += 1) {
    const a = polygon[i] as Point2;
    const b = polygon[j] as Point2;
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) {
      inside = !inside;
    }
  }
  return inside;
}

function cross(o: Point2, a: Point2, b: Point2): number {
  return (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
}

function segmentsCross(a: Point2, b: Point2, c: Point2, d: Point2): boolean {
  const d1 = cross(c, d, a);
  const d2 = cross(c, d, b);
  const d3 = cross(a, b, c);
  const d4 = cross(a, b, d);
  return d1 * d2 < 0 && d3 * d4 < 0;
}

function rectCorners(r: Rect): Point2[] {
  return [
    { x: r.minX, y: r.minY },
    { x: r.maxX, y: r.minY },
    { x: r.maxX, y: r.maxY },
    { x: r.minX, y: r.maxY },
  ];
}

/** True when the rectangle and the polygon share any area or boundary. */
function rectHitsPolygon(r: Rect, polygon: readonly Point2[]): boolean {
  const corners = rectCorners(r);
  if (corners.some((c) => pointInPolygon(c, polygon))) return true;
  if (polygon.some((v) => pointInRect(v, r))) return true;
  for (let i = 0; i < polygon.length; i += 1) {
    const a = polygon[i] as Point2;
    const b = polygon[(i + 1) % polygon.length] as Point2;
    for (let k = 0; k < 4; k += 1) {
      if (segmentsCross(a, b, corners[k] as Point2, corners[(k + 1) % 4] as Point2)) return true;
    }
  }
  return false;
}

function pointSegmentDistance(p: Point2, a: Point2, b: Point2): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lengthSquared = dx * dx + dy * dy;
  const t = lengthSquared === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / lengthSquared));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

function pointRectDistance(p: Point2, r: Rect): number {
  const dx = Math.max(r.minX - p.x, 0, p.x - r.maxX);
  const dy = Math.max(r.minY - p.y, 0, p.y - r.maxY);
  return Math.hypot(dx, dy);
}

/** Smallest distance between a segment and a rectangle (0 when they meet). */
export function segmentRectDistance(a: Point2, b: Point2, r: Rect): number {
  if (pointInRect(a, r) || pointInRect(b, r)) return 0;
  const corners = rectCorners(r);
  for (let k = 0; k < 4; k += 1) {
    if (segmentsCross(a, b, corners[k] as Point2, corners[(k + 1) % 4] as Point2)) return 0;
  }
  let best = Math.min(pointRectDistance(a, r), pointRectDistance(b, r));
  for (const c of corners) best = Math.min(best, pointSegmentDistance(c, a, b));
  return best;
}

/** A world point seen from the part: its centre is the origin, its sides are upright. */
function toPartFrame(part: BuildingPart, p: Point2): Point2 {
  const rad = (-part.rotationDegrees * Math.PI) / 180;
  const dx = p.x - part.x;
  const dy = p.y - part.y;
  return { x: dx * Math.cos(rad) - dy * Math.sin(rad), y: dx * Math.sin(rad) + dy * Math.cos(rad) };
}

function partFrameRect(part: BuildingPart): Rect {
  return { minX: -part.width / 2, minY: -part.height / 2, maxX: part.width / 2, maxY: part.height / 2 };
}

/** Smallest distance between a part's footprint and a segment (0 when they meet), at any angle. */
export function partSegmentDistance(part: BuildingPart, a: Point2, b: Point2): number {
  return segmentRectDistance(toPartFrame(part, a), toPartFrame(part, b), partFrameRect(part));
}

/** True when a part's footprint and a polygon share any area or boundary, at any angle. */
export function partHitsPolygon(part: BuildingPart, polygon: readonly Point2[]): boolean {
  return rectHitsPolygon(
    partFrameRect(part),
    polygon.map((p) => toPartFrame(part, p)),
  );
}
