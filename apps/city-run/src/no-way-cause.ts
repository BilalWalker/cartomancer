// Decides whether a "no way" result is really the lake's doing. Pure, no
// DOM and no clock. The voice only names the lake for the "lake" cause.
import type { BlockedAreaData, NoWayReason } from "@kit/index.js";

export type NoWayCause = "lake" | "other";

interface Point {
  x: number;
  y: number;
}

/** A road reduced to its centre line, ends resolved from the node ids. */
export interface RoadSegment {
  id: string;
  from: Point;
  to: Point;
}

function cross(o: Point, a: Point, b: Point): number {
  return (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
}

function within(p: Point, a: Point, b: Point): boolean {
  return (
    Math.min(a.x, b.x) <= p.x &&
    p.x <= Math.max(a.x, b.x) &&
    Math.min(a.y, b.y) <= p.y &&
    p.y <= Math.max(a.y, b.y)
  );
}

function segmentsMeet(p1: Point, p2: Point, p3: Point, p4: Point): boolean {
  const d1 = cross(p3, p4, p1);
  const d2 = cross(p3, p4, p2);
  const d3 = cross(p1, p2, p3);
  const d4 = cross(p1, p2, p4);
  if (((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0))) {
    return true;
  }
  return (
    (d1 === 0 && within(p1, p3, p4)) ||
    (d2 === 0 && within(p2, p3, p4)) ||
    (d3 === 0 && within(p3, p1, p2)) ||
    (d4 === 0 && within(p4, p1, p2))
  );
}

function inside(p: Point, polygon: readonly Point[]): boolean {
  let result = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i];
    const b = polygon[j];
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) {
      result = !result;
    }
  }
  return result;
}

/** Same meaning as the engine's test: touches, crosses or lies inside. */
function meets(road: RoadSegment, polygon: readonly Point[]): boolean {
  const n = polygon.length;
  if (n === 0) return false;
  for (let i = 0; i < n; i++) {
    if (segmentsMeet(road.from, road.to, polygon[i], polygon[(i + 1) % n])) return true;
  }
  return inside(road.from, polygon);
}

/** Resolve each road's ends from the node list. Roads with a missing node are dropped. */
export function roadSegments(
  nodes: readonly { id: string; x: number; y: number }[],
  roads: readonly { id: string; fromNodeId: string; toNodeId: string }[],
): RoadSegment[] {
  const byId = new Map(nodes.map((node) => [node.id, node]));
  const out: RoadSegment[] = [];
  for (const road of roads) {
    const from = byId.get(road.fromNodeId);
    const to = byId.get(road.toNodeId);
    if (from && to) out.push({ id: road.id, from, to });
  }
  return out;
}

/**
 * "lake" only when the reason is `blocked-roads-cut-the-way`, at least one
 * road is left out, and every road left out meets areas of kind `water`
 * only (no mountain, no wall). Anything else is "other".
 */
export function classifyNoWayCause(
  reason: NoWayReason,
  blockedRoads: readonly { roadId: string }[],
  blockedAreas: readonly BlockedAreaData[],
  roads: readonly RoadSegment[],
): NoWayCause {
  if (reason !== "blocked-roads-cut-the-way") return "other";
  if (blockedRoads.length === 0) return "other";
  const byId = new Map(roads.map((road) => [road.id, road]));
  for (const { roadId } of blockedRoads) {
    const road = byId.get(roadId);
    if (!road) return "other";
    const kinds = blockedAreas.filter((area) => meets(road, area.polygon)).map((area) => area.kind);
    if (kinds.length === 0 || kinds.some((kind) => kind !== "water")) return "other";
  }
  return "lake";
}
