// Snapping of a pointer position: node, then road, then grid, then free.

import { distance, EPS, projectToSegment } from "./geometry.js";
import type { Document, Pt, SnapOptions, SnapResult, WorkAreaSize } from "./types.js";

export function clampToSize(p: Pt, size: WorkAreaSize): Pt {
  return {
    x: Math.min(size.width, Math.max(0, p.x)),
    y: Math.min(size.height, Math.max(0, p.y)),
  };
}

function gridValue(v: number, step: number, max: number): number {
  const g = Math.round(v / step) * step;
  return g > max ? Math.floor(max / step) * step : g;
}

export function snapPoint(doc: Document, point: Pt, options: SnapOptions): SnapResult {
  const { radiusWorld, gridStep, size } = options;
  const p = clampToSize(point, size);

  // 1. Nearest Node within the radius (ties: lowest id).
  let bestNode: { id: string; d: number; x: number; y: number } | null = null;
  for (const n of doc.nodes) {
    const d = distance(p, n);
    if (d > radiusWorld) continue;
    if (!bestNode || d < bestNode.d || (d === bestNode.d && n.id < bestNode.id)) {
      bestNode = { id: n.id, d, x: n.x, y: n.y };
    }
  }
  if (bestNode) {
    return { kind: "node", point: { x: bestNode.x, y: bestNode.y }, nodeId: bestNode.id };
  }

  // 2. Nearest point on the nearest Road (ties: lowest road id).
  const byId = new Map(doc.nodes.map((n) => [n.id, n]));
  let bestRoad: { id: string; d: number; point: Pt; from: string; to: string } | null = null;
  for (const r of doc.roads) {
    const a = byId.get(r.fromNodeId);
    const b = byId.get(r.toNodeId);
    if (!a || !b) continue;
    const proj = projectToSegment(p, a, b);
    if (proj.distance > radiusWorld) continue;
    if (!bestRoad || proj.distance < bestRoad.d || (proj.distance === bestRoad.d && r.id < bestRoad.id)) {
      bestRoad = { id: r.id, d: proj.distance, point: proj.point, from: r.fromNodeId, to: r.toNodeId };
    }
  }
  if (bestRoad) {
    // A point within EPS of a Road end is that end's Node.
    let endId: string | null = null;
    let endD = Infinity;
    for (const id of [bestRoad.from, bestRoad.to]) {
      const n = byId.get(id)!;
      const d = distance(bestRoad.point, n);
      if (d < EPS && (d < endD || (d === endD && endId !== null && id < endId))) {
        endId = id;
        endD = d;
      }
    }
    if (endId !== null) {
      const n = byId.get(endId)!;
      return { kind: "node", point: { x: n.x, y: n.y }, nodeId: endId };
    }
    return { kind: "road", point: bestRoad.point, roadId: bestRoad.id };
  }

  // 3. The Grid, if on.
  if (gridStep !== null && gridStep > 0) {
    return {
      kind: "grid",
      point: { x: gridValue(p.x, gridStep, size.width), y: gridValue(p.y, gridStep, size.height) },
    };
  }

  // 4. The point itself.
  return { kind: "free", point: p };
}
