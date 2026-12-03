// The height of a point of a road. A point may stand above the ground
// (`elevation` in the map file, in world units): the tilted views draw the
// roads that meet there raised, sloping to the height of their other end.
// Height 0 is the ground, and is kept as no field at all.

import { streetOf } from "./centre-line.js";
import type { Document } from "./types.js";

export type NodeHeightResult = { doc: Document } | { doc: Document; error: "bad-height" };

/** The height of a point; 0 for a point on the ground or an unknown point. */
export function nodeHeightOf(doc: Document, nodeId: string): number {
  const height = doc.nodes.find((n) => n.id === nodeId)?.elevation;
  return typeof height === "number" && Number.isFinite(height) && height > 0 ? height : 0;
}

/**
 * Sets the height of a point. Not a number of 0 or more gives `bad-height`;
 * the height it already has, or an unknown point, gives the same Document.
 */
export function setNodeHeight(doc: Document, nodeId: string, height: number): NodeHeightResult {
  if (typeof height !== "number" || !Number.isFinite(height) || height < 0) return { doc, error: "bad-height" };
  const node = doc.nodes.find((n) => n.id === nodeId);
  if (node === undefined || nodeHeightOf(doc, nodeId) === height) return { doc };
  const nodes = doc.nodes.map((n) => {
    if (n.id !== nodeId) return n;
    const { elevation: _old, ...flat } = n;
    return height === 0 ? flat : { ...flat, elevation: height };
  });
  return { doc: { ...doc, nodes } };
}

export type StreetHeightResult =
  | { doc: Document; points: number }
  | { doc: Document; error: "bad-height" | "no-inner-points" };

/**
 * The points of the street of `roadId` that lie between its two ends: the
 * points where two roads of the street meet, minus the ends of the street.
 * A street that is a ring has no ends, so all its points are inner points.
 */
export function innerPointsOf(doc: Document, roadId: string): string[] {
  const street = new Set(streetOf(doc, roadId));
  const met = new Map<string, number>();
  for (const road of doc.roads) {
    if (!street.has(road.id)) continue;
    for (const id of [road.fromNodeId, road.toNodeId]) met.set(id, (met.get(id) ?? 0) + 1);
  }
  return doc.nodes.filter((n) => (met.get(n.id) ?? 0) >= 2).map((n) => n.id);
}

/**
 * Raises a whole street as a bridge: every point between the two ends of
 * the street of `roadId` gets `height`, and the ends stay as they are, so
 * the road slopes up from them. `points` is how many points changed. A
 * street with no point between its ends gives `no-inner-points`.
 */
export function setStreetHeight(doc: Document, roadId: string, height: number): StreetHeightResult {
  if (typeof height !== "number" || !Number.isFinite(height) || height < 0) return { doc, error: "bad-height" };
  if (!doc.roads.some((r) => r.id === roadId)) return { doc, points: 0 };
  const inner = innerPointsOf(doc, roadId);
  if (inner.length === 0) return { doc, error: "no-inner-points" };
  let next = doc;
  let points = 0;
  for (const id of inner) {
    const result = setNodeHeight(next, id, height);
    if ("error" in result || result.doc === next) continue;
    next = result.doc;
    points += 1;
  }
  return { doc: next, points };
}
