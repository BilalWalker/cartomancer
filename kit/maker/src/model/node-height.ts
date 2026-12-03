// The height of a point of a road. A point may stand above the ground
// (`elevation` in the map file, in world units): the tilted views draw the
// roads that meet there raised, sloping to the height of their other end.
// Height 0 is the ground, and is kept as no field at all.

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
