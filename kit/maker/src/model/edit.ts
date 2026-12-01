// Editing commands. Each takes a Document and returns a new one; the
// argument is never changed. Road constructors come first; the other
// commands (move, delete, settings) follow in later tasks.

import type { RoadKind } from "@kit/index.js";
import { nextId } from "./ids.js";
import type { Document, NodeData, Pt, RoadData } from "./types.js";

/** Default Road widths in world units. */
export const DEFAULT_ROAD_WIDTH: Readonly<Record<RoadKind, number>> = {
  main: 12,
  side: 8,
  footpath: 3,
  corridor: 6,
};

export function defaultRoadWidth(kind: RoadKind): number {
  return DEFAULT_ROAD_WIDTH[kind];
}

export function isValidWidth(width: number): boolean {
  return Number.isFinite(width) && width > 0;
}

/** Adds a Node at `point`. */
export function addNode(doc: Document, point: Pt): { doc: Document; node: NodeData } {
  const { id, counters } = nextId(doc, "node");
  const node: NodeData = { id, x: point.x, y: point.y };
  return { doc: { ...doc, nodes: [...doc.nodes, node], counters }, node };
}

/** Adds a Road between two existing Nodes. The width defaults by kind. */
export function addRoad(
  doc: Document,
  fromNodeId: string,
  toNodeId: string,
  kind: RoadKind,
  width: number = defaultRoadWidth(kind),
  oneWay?: boolean,
): { doc: Document; road: RoadData } {
  const { id, counters } = nextId(doc, "road");
  const road: RoadData = { id, fromNodeId, toNodeId, width, kind };
  if (oneWay) road.oneWay = true;
  return { doc: { ...doc, roads: [...doc.roads, road], counters }, road };
}
