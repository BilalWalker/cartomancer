// Heights of roads. A node may carry an `elevation` (world units above the
// ground); a road rises or falls evenly between its two nodes. Only the
// tilted views show it: they draw the road, the route line on it and the
// player marker at that height, so a bridge stands above the water. Routing,
// distances and the flat views do not use it.

import { isNoUsableRoad, snapToRoad } from "../snapping.js";
import type { EngineMap, Route } from "../types.js";

interface Heights {
  any: boolean;
  byNode: Map<string, number>;
  ends: Map<string, { x1: number; y1: number; e1: number; x2: number; y2: number; e2: number; width: number }>;
}

const heightsOf = new WeakMap<EngineMap, Heights>();

function heights(map: EngineMap): Heights {
  let found = heightsOf.get(map);
  if (found !== undefined && found.ends.size === map.roads.length && found.byNode.size === map.nodes.length) return found;
  const byNode = new Map<string, number>();
  let any = false;
  for (const node of map.nodes) {
    const e = typeof node.elevation === "number" && Number.isFinite(node.elevation) && node.elevation > 0 ? node.elevation : 0;
    if (e > 0) any = true;
    byNode.set(node.id, e);
  }
  const at = new Map(map.nodes.map((n) => [n.id, n]));
  const ends: Heights["ends"] = new Map();
  for (const road of map.roads) {
    const a = at.get(road.fromNodeId);
    const b = at.get(road.toNodeId);
    if (a === undefined || b === undefined) continue;
    ends.set(road.id, {
      x1: a.x,
      y1: a.y,
      e1: byNode.get(a.id) ?? 0,
      x2: b.x,
      y2: b.y,
      e2: byNode.get(b.id) ?? 0,
      width: road.width,
    });
  }
  found = { any, byNode, ends };
  heightsOf.set(map, found);
  return found;
}

/** True when some node of the map stands above the ground. */
export function hasElevation(map: EngineMap): boolean {
  return heights(map).any;
}

/** The elevations of a road's two ends, from node to node; both 0 for a road on the ground or an unknown road. */
export function roadEndElevations(map: EngineMap, roadId: string): [number, number] {
  const road = heights(map).ends.get(roadId);
  return road === undefined ? [0, 0] : [road.e1, road.e2];
}

/** The elevation of a road at the point of it nearest to `point`; 0 for an unknown road. */
export function roadElevationAt(map: EngineMap, roadId: string, point: { x: number; y: number }): number {
  const road = heights(map).ends.get(roadId);
  if (road === undefined || (road.e1 === 0 && road.e2 === 0)) return 0;
  const dx = road.x2 - road.x1;
  const dy = road.y2 - road.y1;
  const length2 = dx * dx + dy * dy;
  const t = length2 === 0 ? 0 : Math.min(1, Math.max(0, ((point.x - road.x1) * dx + (point.y - road.y1) * dy) / length2));
  return road.e1 + (road.e2 - road.e1) * t;
}

/**
 * The elevation of the ground under a point: that of the nearest usable road
 * when the point lies on it (within half its width), else 0.
 */
export function elevationAt(map: EngineMap, point: { x: number; y: number }): number {
  const known = heights(map);
  if (!known.any) return 0;
  const snapped = snapToRoad(map, point);
  if (isNoUsableRoad(snapped)) return 0;
  const road = known.ends.get(snapped.roadId);
  if (road === undefined) return 0;
  if (Math.hypot(point.x - snapped.x, point.y - snapped.y) > road.width / 2) return 0;
  return roadElevationAt(map, snapped.roadId, snapped);
}

/**
 * The height the player stands at. Where one road crosses over another, two
 * roads lie under the same point, and the nearest one may be the wrong one:
 * a player under a deck would jump up onto it. So when the player has a
 * route and lies on the road its first part runs along, that road's height
 * is taken; otherwise `elevationAt` decides.
 */
export function playerElevation(map: EngineMap, point: { x: number; y: number }, route?: Route): number {
  const known = heights(map);
  if (!known.any) return 0;
  const roadId = route?.parts[0]?.roadId;
  const road = roadId === undefined ? undefined : known.ends.get(roadId);
  if (roadId !== undefined && road !== undefined) {
    const dx = road.x2 - road.x1;
    const dy = road.y2 - road.y1;
    const length2 = dx * dx + dy * dy;
    const t = length2 === 0 ? 0 : Math.min(1, Math.max(0, ((point.x - road.x1) * dx + (point.y - road.y1) * dy) / length2));
    const off = Math.hypot(point.x - (road.x1 + dx * t), point.y - (road.y1 + dy * t));
    if (off <= road.width / 2) return road.e1 + (road.e2 - road.e1) * t;
  }
  return elevationAt(map, point);
}
