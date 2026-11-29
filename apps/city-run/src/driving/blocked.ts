import type { EngineMap } from "@kit/index.js";

export interface Point {
  x: number;
  y: number;
}

export interface Extent {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

/**
 * How far, in world units, the extent reaches past the outermost map
 * feature. The car may leave the roads a little but cannot run away.
 */
export const EXTENT_MARGIN = 50;

const EDGE_EPSILON = 1e-9;

function onSegment(p: Point, a: Point, b: Point): boolean {
  const cross = (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x);
  const length = Math.hypot(b.x - a.x, b.y - a.y);
  if (Math.abs(cross) > EDGE_EPSILON * Math.max(1, length)) return false;
  return (
    p.x >= Math.min(a.x, b.x) - EDGE_EPSILON &&
    p.x <= Math.max(a.x, b.x) + EDGE_EPSILON &&
    p.y >= Math.min(a.y, b.y) - EDGE_EPSILON &&
    p.y <= Math.max(a.y, b.y) + EDGE_EPSILON
  );
}

/**
 * Ray casting. A point exactly on an edge or a vertex counts as INSIDE, so
 * the car stays out of the boundary itself. A polygon with fewer than three
 * points contains nothing.
 */
export function pointInPolygon(point: Point, polygon: readonly Point[]): boolean {
  if (polygon.length < 3) return false;
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i]!;
    const b = polygon[j]!;
    if (onSegment(point, a, b)) return true;
    if (a.y > point.y !== b.y > point.y) {
      const crossX = ((b.x - a.x) * (point.y - a.y)) / (b.y - a.y) + a.x;
      if (point.x < crossX) inside = !inside;
    }
  }
  return inside;
}

/** True when any blocked area of the map contains the point. */
export function insideBlockedArea(map: EngineMap, point: Point): boolean {
  return map.blockedAreas.some((area) => pointInPolygon(point, area.polygon));
}

/**
 * Bounding box of nodes, places, prop centres and blocked polygon points,
 * grown by EXTENT_MARGIN on every side. A map with none of these gives a
 * box around the origin.
 */
export function mapExtent(map: EngineMap): Extent {
  const points: Point[] = [
    ...map.nodes,
    ...map.places,
    ...map.props,
    ...map.blockedAreas.flatMap((area) => area.polygon),
  ];
  if (points.length === 0) {
    return { minX: -EXTENT_MARGIN, minY: -EXTENT_MARGIN, maxX: EXTENT_MARGIN, maxY: EXTENT_MARGIN };
  }
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of points) {
    minX = Math.min(minX, p.x);
    minY = Math.min(minY, p.y);
    maxX = Math.max(maxX, p.x);
    maxY = Math.max(maxY, p.y);
  }
  return {
    minX: minX - EXTENT_MARGIN,
    minY: minY - EXTENT_MARGIN,
    maxX: maxX + EXTENT_MARGIN,
    maxY: maxY + EXTENT_MARGIN,
  };
}

/** True when the point is inside the extent, edges included. */
export function insideExtent(extent: Extent, point: Point): boolean {
  return (
    point.x >= extent.minX &&
    point.x <= extent.maxX &&
    point.y >= extent.minY &&
    point.y <= extent.maxY
  );
}
