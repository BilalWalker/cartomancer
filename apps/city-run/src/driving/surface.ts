import { isNoUsableRoad, snapToRoad } from "@kit/index.js";
import type { EngineMap } from "@kit/index.js";
import type { Surface } from "./car";

/**
 * Where a point is: on a road when its distance to the nearest usable road
 * centre line is at most half that road's width (exactly half counts as on
 * the road). With no usable road at all, the point is off-road.
 */
export function roadSurface(map: EngineMap, point: { x: number; y: number }): Surface {
  const snapped = snapToRoad(map, point);
  if (isNoUsableRoad(snapped)) return { onRoad: false };
  const road = map.roads.find((r) => r.id === snapped.roadId);
  if (road === undefined) return { onRoad: false };
  const distance = Math.hypot(point.x - snapped.x, point.y - snapped.y);
  return { onRoad: distance <= road.width / 2 };
}
