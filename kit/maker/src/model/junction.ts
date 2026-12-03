// Junctions: splitting a Road at a point, drawing a Road path with
// joins at crossings, and joining the crossings that already exist.

import type { RoadKind } from "@kit/index.js";
import { distance, EPS, onSegment, projectToSegment, segmentCrossing } from "./geometry.js";
import { addNode, addRoad, defaultRoadWidth, isValidWidth } from "./edit.js";
import { nextId } from "./ids.js";
import type { Document, EditError, EditNote, NodeData, Pt, RoadData, SnapResult } from "./types.js";

/**
 * Rounds to 0.01 only when that changes the value by float noise. A real
 * rounding would move the new Node off both Roads, and at a shallow
 * angle the pieces would then cross other Roads far from the Node.
 */
const clean = (v: number): number => {
  const r = Math.round(v * 100) / 100;
  return Math.abs(r - v) < 1e-9 ? r : v;
};

/**
 * A proper crossing of a-b and c-d. When an end of one segment lies on
 * the other, the two touch (or overlap along a line) and do not cross;
 * those cases are handled through Nodes on the segment. The point must
 * lie on both segments, which guards against nearly parallel pairs.
 */
export function properCrossing(a: Pt, b: Pt, c: Pt, d: Pt): Pt | null {
  if (onSegment(a, c, d) || onSegment(b, c, d) || onSegment(c, a, b) || onSegment(d, a, b)) return null;
  const p = segmentCrossing(a, b, c, d);
  if (!p || !onSegment(p, a, b) || !onSegment(p, c, d)) return null;
  return p;
}

function nodeMap(doc: Document): Map<string, NodeData> {
  return new Map(doc.nodes.map((n) => [n.id, n]));
}

/** The nearest Node closer than EPS to `p`, or undefined. */
function nodeNear(doc: Document, p: Pt): NodeData | undefined {
  let best: NodeData | undefined;
  let bestD = EPS;
  for (const n of doc.nodes) {
    const d = distance(p, n);
    if (d < bestD) {
      best = n;
      bestD = d;
    }
  }
  return best;
}

/** The Road with the point on it (closer than EPS), nearest first, lowest id on ties. */
function roadNear(doc: Document, p: Pt): RoadData | undefined {
  const nodes = nodeMap(doc);
  let best: RoadData | undefined;
  let bestD = EPS;
  for (const r of doc.roads) {
    const a = nodes.get(r.fromNodeId);
    const b = nodes.get(r.toNodeId);
    if (!a || !b) continue;
    const d = projectToSegment(p, a, b).distance;
    if (d < bestD || (best !== undefined && d === bestD && r.id < best.id)) {
      best = r;
      bestD = d;
    }
  }
  return best;
}

/**
 * Replaces a Road by two at `point`. The first keeps the id, the start
 * Node and the attributes; the second gets a new id, starts at the new
 * Node, ends at the old end Node and copies kind, width and oneWay. A
 * point within EPS of an end of the Road gives that end's Node and no split.
 */
export function splitRoadAt(doc: Document, roadId: string, point: Pt): { doc: Document; nodeId: string } {
  const index = doc.roads.findIndex((r) => r.id === roadId);
  if (index < 0) throw new RangeError(`unknown-road:${roadId}`);
  const road = doc.roads[index]!;
  const end = [road.fromNodeId, road.toNodeId]
    .map((id) => doc.nodes.find((n) => n.id === id))
    .find((n) => n !== undefined && distance(n, point) < EPS);
  if (end) return { doc, nodeId: end.id };
  const added = addNode(doc, point);
  return splitWithNode(added.doc, index, added.node.id);
}

function splitWithNode(doc: Document, index: number, nodeId: string): { doc: Document; nodeId: string } {
  const road = doc.roads[index]!;
  const { id, counters } = nextId(doc, "road");
  const first: RoadData = { ...road, toNodeId: nodeId };
  const second: RoadData = { ...road, id, fromNodeId: nodeId };
  const roads = doc.roads.slice();
  roads[index] = first;
  roads.push(second);
  return { doc: { ...doc, roads, counters }, nodeId };
}

/** A Node at `point`: an existing one within EPS, else a split of the Road it lies on, else a new one. */
export function resolveNode(doc: Document, point: Pt, nodeId?: string): { doc: Document; nodeId: string } {
  if (nodeId !== undefined) {
    const n = doc.nodes.find((x) => x.id === nodeId);
    if (n && distance(n, point) < EPS) return { doc, nodeId: n.id };
  }
  const near = nodeNear(doc, point);
  if (near) return { doc, nodeId: near.id };
  const road = roadNear(doc, point);
  if (road) return splitRoadAt(doc, road.id, point);
  const added = addNode(doc, point);
  return { doc: added.doc, nodeId: added.node.id };
}

/** The Node for a crossing of Road `roadId` at `point`. */
function crossingNode(doc: Document, roadId: string, point: Pt): { doc: Document; nodeId: string } {
  const p = { x: clean(point.x), y: clean(point.y) };
  const near = nodeNear(doc, p);
  if (near) return splitAtExistingNode(doc, roadId, near);
  return splitRoadAt(doc, roadId, p);
}

/** Splits a Road at a Node that already exists (it may be the end of the Road: then nothing changes). */
function splitAtExistingNode(doc: Document, roadId: string, node: NodeData): { doc: Document; nodeId: string } {
  const index = doc.roads.findIndex((r) => r.id === roadId);
  const road = doc.roads[index]!;
  if (road.fromNodeId === node.id || road.toNodeId === node.id) return { doc, nodeId: node.id };
  return splitWithNode(doc, index, node.id);
}

function joined(doc: Document, a: string, b: string): boolean {
  return doc.roads.some(
    (r) => (r.fromNodeId === a && r.toNodeId === b) || (r.fromNodeId === b && r.toNodeId === a),
  );
}

export type RoadPathResult = { doc: Document; notes: EditNote[] } | EditError;

/**
 * Draws one Road through the snapped points. Ends snap to Nodes or Roads
 * (a Road is split there), every crossing with another Road becomes a
 * Node, and no second Road is made between two Nodes that a Road joins.
 */
export function addRoadPath(
  doc: Document,
  snaps: readonly SnapResult[],
  road: { kind: RoadKind; width?: number },
): RoadPathResult {
  const width = road.width ?? defaultRoadWidth(road.kind);
  if (!isValidWidth(width)) return { error: "bad-number" };

  const notes: EditNote[] = [];
  const points: SnapResult[] = [];
  for (const s of snaps) {
    const last = points[points.length - 1];
    if (last && distance(last.point, s.point) < EPS) {
      notes.push({ code: "doubled-point", at: s.point });
    } else {
      points.push(s);
    }
  }
  if (points.length < 2) return { doc, notes };

  let cur = doc;
  let prev = resolveNode(cur, points[0]!.point, points[0]!.nodeId);
  cur = prev.doc;
  for (let i = 1; i < points.length; i++) {
    const next = resolveNode(cur, points[i]!.point, points[i]!.nodeId);
    cur = next.doc;
    if (next.nodeId === prev.nodeId) {
      notes.push({ code: "doubled-point", at: points[i]!.point });
      continue;
    }
    cur = drawSegment(cur, prev.nodeId, next.nodeId, road.kind, width, notes);
    prev = next;
  }
  return { doc: cur, notes };
}

function drawSegment(
  start: Document,
  fromId: string,
  toId: string,
  kind: RoadKind,
  width: number,
  notes: EditNote[],
): Document {
  let doc = start;
  const nodes = nodeMap(doc);
  const pa = nodes.get(fromId)!;
  const pb = nodes.get(toId)!;

  // Break points: Nodes lying on the segment, and crossings with existing Roads.
  const chain = new Set<string>();
  for (const n of doc.nodes) {
    if (n.id !== fromId && n.id !== toId && onSegment(n, pa, pb)) chain.add(n.id);
  }
  const crossings: { roadId: string; point: Pt }[] = [];
  for (const r of doc.roads) {
    const a = nodes.get(r.fromNodeId);
    const b = nodes.get(r.toNodeId);
    if (!a || !b) continue;
    const c = properCrossing(pa, pb, a, b);
    if (c) crossings.push({ roadId: r.id, point: c });
  }
  for (const c of crossings) {
    const made = crossingNode(doc, c.roadId, c.point);
    doc = made.doc;
    if (made.nodeId !== fromId && made.nodeId !== toId) chain.add(made.nodeId);
  }

  const after = nodeMap(doc);
  const middle = [...chain].sort((u, v) => distance(pa, after.get(u)!) - distance(pa, after.get(v)!));
  const ids = [fromId, ...middle, toId];
  for (let i = 0; i + 1 < ids.length; i++) {
    const u = ids[i]!;
    const v = ids[i + 1]!;
    if (joined(doc, u, v)) {
      const a = after.get(u)!;
      const b = after.get(v)!;
      notes.push({ code: "overlap", at: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } });
    } else {
      doc = addRoad(doc, u, v, kind, width).doc;
    }
  }
  return doc;
}

/** True when one of the two pieces (a-b, c-d) is a raised deck and the other lies on the ground. */
function passesOverPair(a: NodeData, b: NodeData, c: NodeData, d: NodeData): boolean {
  const low = (p: NodeData, q: NodeData): number => Math.min(p.elevation ?? 0, q.elevation ?? 0);
  const high = (p: NodeData, q: NodeData): number => Math.max(p.elevation ?? 0, q.elevation ?? 0);
  return (low(a, b) >= DECK_CLEAR && high(c, d) === 0) || (low(c, d) >= DECK_CLEAR && high(a, b) === 0);
}

/** A piece counts as a deck over another when both its ends stand at least this high. */
export const DECK_CLEAR = 5;

/** The first pair of Roads that cross without a shared Node, with the crossing point. */
function findCrossing(doc: Document): { first: string; second: string; point: Pt } | null {
  const nodes = nodeMap(doc);
  const roads = doc.roads;
  for (let i = 0; i < roads.length; i++) {
    const r = roads[i]!;
    const a = nodes.get(r.fromNodeId);
    const b = nodes.get(r.toNodeId);
    if (!a || !b) continue;
    for (let j = i + 1; j < roads.length; j++) {
      const s = roads[j]!;
      const c = nodes.get(s.fromNodeId);
      const d = nodes.get(s.toNodeId);
      if (!c || !d) continue;
      const point = properCrossing(a, b, c, d);
      // A bridge over a road on the ground crosses it without meeting it: nothing to join.
      if (point && !passesOverPair(a, b, c, d)) return { first: r.id, second: s.id, point };
    }
  }
  return null;
}

/** The first Road with a Node inside it (not at an end), or null. */
function findNodeInside(doc: Document): { roadId: string; node: NodeData } | null {
  const nodes = nodeMap(doc);
  for (const r of doc.roads) {
    const a = nodes.get(r.fromNodeId);
    const b = nodes.get(r.toNodeId);
    if (!a || !b) continue;
    for (const n of doc.nodes) {
      if (n.id === r.fromNodeId || n.id === r.toNodeId) continue;
      // A raised point stands over the road, not on it.
      if ((n.elevation ?? 0) > 0 && (a.elevation ?? 0) === 0 && (b.elevation ?? 0) === 0) continue;
      if (distance(n, a) < EPS || distance(n, b) < EPS) continue;
      if (onSegment(n, a, b)) return { roadId: r.id, node: n };
    }
  }
  return null;
}

/**
 * Makes a Node at every crossing of two existing Roads and splits both
 * there. A Road with a Node inside it is split at that Node first, so a
 * crossing Node also splits every other Road through the same point.
 */
export function joinCrossings(doc: Document): Document {
  let cur = doc;
  // Each pass removes one crossing or one Node inside a Road; the cap
  // stops a loop that float rounding could cause.
  const cap = 8 * (doc.roads.length + 1) ** 2;
  for (let pass = 0; pass < cap; pass++) {
    const inside = findNodeInside(cur);
    if (inside) {
      cur = splitAtExistingNode(cur, inside.roadId, inside.node).doc;
      continue;
    }
    const found = findCrossing(cur);
    if (!found) break;
    cur = crossingNode(cur, found.first, found.point).doc;
  }
  return cur;
}
