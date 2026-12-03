// Editing commands. Each takes a Document and returns a new one; the
// argument is never changed. Road constructors come first; the other
// commands (move, delete, settings) follow in later tasks.

import { deleteGround } from "./ground.js";
import type { RoadKind } from "@kit/index.js";
import { nextId } from "./ids.js";
import type { Document, EditErrorCode, EditNote, ItemRef, NodeData, Pt, RoadData } from "./types.js";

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

/** Result of a command: the new Document, or the same Document and an error code. */
export type EditResult = { doc: Document; notes: EditNote[] } | { doc: Document; error: EditErrorCode };

function fail(doc: Document): EditResult {
  return { doc, error: "bad-number" };
}

function isFinitePoint(p: Pt): boolean {
  return Number.isFinite(p.x) && Number.isFinite(p.y);
}

/** Moves a Node. Ids, attachments and counts stay as they are. */
export function moveNode(doc: Document, nodeId: string, to: Pt): EditResult {
  if (!isFinitePoint(to)) return fail(doc);
  if (!doc.nodes.some((n) => n.id === nodeId)) return { doc, notes: [] };
  const nodes = doc.nodes.map((n) => (n.id === nodeId ? { ...n, x: to.x, y: to.y } : n));
  return { doc: { ...doc, nodes }, notes: [] };
}

/**
 * Deletes one item. A Node takes the Roads that use it with it; the other
 * Nodes stay (one left alone is a loose end). An unknown id changes nothing.
 */
export function deleteItem(doc: Document, ref: ItemRef): { doc: Document; notes: EditNote[] } {
  const keep = <T extends { id: string }>(list: T[]): T[] => list.filter((x) => x.id !== ref.id);
  switch (ref.type) {
    case "node":
      return {
        doc: {
          ...doc,
          nodes: keep(doc.nodes),
          roads: doc.roads.filter((r) => r.fromNodeId !== ref.id && r.toNodeId !== ref.id),
        },
        notes: [],
      };
    case "road":
      return { doc: { ...doc, roads: keep(doc.roads) }, notes: [] };
    case "place":
      return { doc: { ...doc, places: keep(doc.places) }, notes: [] };
    case "area":
      return { doc: { ...doc, blockedAreas: keep(doc.blockedAreas) }, notes: [] };
    case "prop":
      return { doc: { ...doc, props: keep(doc.props) }, notes: [] };
    case "ground":
      return { doc: deleteGround(doc, ref.id).doc, notes: [] };
  }
}

export interface RoadSettings {
  kind?: RoadKind;
  width?: number;
  oneWay?: boolean;
}

/** Changes the kind, width (above 0) or one-way flag of a Road. */
export function setRoad(doc: Document, roadId: string, settings: RoadSettings): EditResult {
  if (settings.width !== undefined && !isValidWidth(settings.width)) return fail(doc);
  if (!doc.roads.some((r) => r.id === roadId)) return { doc, notes: [] };
  const roads = doc.roads.map((r) => {
    if (r.id !== roadId) return r;
    const next: RoadData = { ...r };
    if (settings.kind !== undefined) next.kind = settings.kind;
    if (settings.width !== undefined) next.width = settings.width;
    if (settings.oneWay !== undefined) {
      if (settings.oneWay) next.oneWay = true;
      else delete next.oneWay;
    }
    return next;
  });
  return { doc: { ...doc, roads }, notes: [] };
}

/** Swaps the two ends of a Road, which turns a one-way Road around. */
export function reverseRoad(doc: Document, roadId: string): { doc: Document; notes: EditNote[] } {
  const roads = doc.roads.map((r) => (r.id === roadId ? { ...r, fromNodeId: r.toNodeId, toNodeId: r.fromNodeId } : r));
  return { doc: { ...doc, roads }, notes: [] };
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
