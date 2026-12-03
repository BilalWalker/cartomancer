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
  if (distance > road.width / 2) return { onRoad: false };
  // A road the map marks as fast lets the car go faster; an ordinary road carries no speed.
  return typeof road.speed === "number" && road.speed > 1 ? { onRoad: true, speed: road.speed } : { onRoad: true };
}

/** Side of one index cell in world units. */
const CELL = 50;

/**
 * A lookup that answers roadSurface for one map without scanning every road.
 * The map is cut into square cells; each cell keeps a small map holding only
 * the roads that come within the widest road's half width of the cell.
 */
export interface SurfaceIndex {
  readonly minX: number;
  readonly minY: number;
  readonly columns: number;
  readonly rows: number;
  readonly cells: readonly (EngineMap | undefined)[];
}

/** Build the index. Call once per map, not once per step. */
export function makeSurfaceIndex(map: EngineMap): SurfaceIndex {
  const nodes = new Map(map.nodes.map((n) => [n.id, n]));
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let reach = 0;
  for (const road of map.roads) reach = Math.max(reach, road.width / 2);
  for (const n of map.nodes) {
    minX = Math.min(minX, n.x - reach);
    minY = Math.min(minY, n.y - reach);
    maxX = Math.max(maxX, n.x + reach);
    maxY = Math.max(maxY, n.y + reach);
  }
  if (!Number.isFinite(minX)) return { minX: 0, minY: 0, columns: 0, rows: 0, cells: [] };
  const columns = Math.max(1, Math.ceil((maxX - minX) / CELL));
  const rows = Math.max(1, Math.ceil((maxY - minY) / CELL));
  const roadLists: (typeof map.roads)[] = [];
  for (let i = 0; i < columns * rows; i += 1) roadLists.push([]);
  for (const road of map.roads) {
    const a = nodes.get(road.fromNodeId);
    const b = nodes.get(road.toNodeId);
    if (a === undefined || b === undefined) continue;
    // Every cell the road's box, grown by the reach, touches.
    const c0 = Math.max(0, Math.floor((Math.min(a.x, b.x) - reach - minX) / CELL));
    const c1 = Math.min(columns - 1, Math.floor((Math.max(a.x, b.x) + reach - minX) / CELL));
    const r0 = Math.max(0, Math.floor((Math.min(a.y, b.y) - reach - minY) / CELL));
    const r1 = Math.min(rows - 1, Math.floor((Math.max(a.y, b.y) + reach - minY) / CELL));
    for (let r = r0; r <= r1; r += 1) {
      for (let c = c0; c <= c1; c += 1) (roadLists[r * columns + c] as typeof map.roads).push(road);
    }
  }
  const cells = roadLists.map((roads) => {
    if (roads.length === 0) return undefined;
    const ids = new Set<string>();
    for (const road of roads) {
      ids.add(road.fromNodeId);
      ids.add(road.toNodeId);
    }
    return { ...map, roads, nodes: map.nodes.filter((n) => ids.has(n.id)) };
  });
  return { minX, minY, columns, rows, cells };
}

/**
 * The same answer as roadSurface(map, point), from the index. A road that
 * could put the point on a road lies within the reach, so it is in the
 * point's cell; a nearest road outside the cell is too far to count.
 */
export function roadSurfaceAt(index: SurfaceIndex, point: { x: number; y: number }): Surface {
  const column = Math.floor((point.x - index.minX) / CELL);
  const row = Math.floor((point.y - index.minY) / CELL);
  if (column < 0 || row < 0 || column >= index.columns || row >= index.rows) return { onRoad: false };
  const cell = index.cells[row * index.columns + column];
  return cell === undefined ? { onRoad: false } : roadSurface(cell, point);
}
