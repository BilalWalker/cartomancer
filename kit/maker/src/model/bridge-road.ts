// A road that passes over the roads it crosses. An ordinary new road gets a
// shared point with every road it crosses: a junction. A bridge road gets
// none: it rises on a ramp before each crossing, runs level over it and
// comes down again, and the road below is left as it is. The heights are
// kept on the road's points (`elevation`), which the tilted views draw.

import { addNode, addRoad, defaultRoadWidth, isValidWidth } from "./edit.js";
import { distance, EPS } from "./geometry.js";
import { addRoadPath, DECK_CLEAR, properCrossing, resolveNode, type RoadPathResult } from "./junction.js";
import type { Document, EditNote, Pt, SnapResult } from "./types.js";
import type { RoadKind } from "@kit/index.js";

/** How high a bridge road stands over a road it crosses, in world units. */
export const BRIDGE_HEIGHT = 9;

/** The bridge is level for this far to each side of a crossing. */
export const BRIDGE_LEVEL = 24;

/** Beyond the level part it comes down to the ground over this distance. */
export const BRIDGE_RAMP = 70;

/** Near its own two ends a bridge road is on the ground: it reaches full height only this far in. */
export const BRIDGE_END_RUN = 30;

/** A road counts as passing over another when both ends of its piece stand at least this high. */
export const BRIDGE_CLEAR = DECK_CLEAR;

/**
 * True when one of the two road pieces is a deck (both its ends at least
 * `BRIDGE_CLEAR` up) and the other lies on the ground: they cross without
 * meeting, and need no shared point.
 */
export function passesOver(
  a: { from: { elevation?: number }; to: { elevation?: number } },
  b: { from: { elevation?: number }; to: { elevation?: number } },
): boolean {
  const low = (r: typeof a): number => Math.min(r.from.elevation ?? 0, r.to.elevation ?? 0);
  const high = (r: typeof a): number => Math.max(r.from.elevation ?? 0, r.to.elevation ?? 0);
  return (low(a) >= BRIDGE_CLEAR && high(b) === 0) || (low(b) >= BRIDGE_CLEAR && high(a) === 0);
}

const round1 = (value: number): number => Math.round(value * 10) / 10;

/**
 * Draws one Road through the snapped points as a bridge over every Road it
 * crosses. Its two ends join the map as any road's ends do. A path that
 * crosses nothing is drawn as an ordinary road.
 */
export function addBridgePath(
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
    if (last && distance(last.point, s.point) < EPS) notes.push({ code: "doubled-point", at: s.point });
    else points.push(s);
  }
  if (points.length < 2) return { doc, notes };

  // How far along the path each of its points lies.
  const along = [0];
  for (let i = 1; i < points.length; i++) along.push(along[i - 1]! + distance(points[i - 1]!.point, points[i]!.point));
  const length = along[along.length - 1]!;
  const at = (s: number): Pt => {
    let i = 1;
    while (i < along.length - 1 && along[i]! < s) i += 1;
    const a = points[i - 1]!.point;
    const b = points[i]!.point;
    const span = along[i]! - along[i - 1]!;
    const t = span > 0 ? Math.min(1, Math.max(0, (s - along[i - 1]!) / span)) : 0;
    return { x: round1(a.x + (b.x - a.x) * t), y: round1(a.y + (b.y - a.y) * t) };
  };

  // Where the path crosses a Road of the map.
  const nodes = new Map(doc.nodes.map((n) => [n.id, n]));
  const crossings: number[] = [];
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]!.point;
    const b = points[i]!.point;
    for (const r of doc.roads) {
      const c = nodes.get(r.fromNodeId);
      const d = nodes.get(r.toNodeId);
      if (!c || !d) continue;
      const hit = properCrossing(a, b, c, d);
      if (hit) crossings.push(along[i - 1]! + distance(a, hit));
    }
  }
  if (crossings.length === 0) return addRoadPath(doc, snaps, road);

  /** The height of the bridge at distance `s` along it. */
  const heightAt = (s: number): number => {
    let best = 0;
    for (const c of crossings) {
      const t = Math.min(1, Math.max(0, 1 - (Math.abs(s - c) - BRIDGE_LEVEL) / BRIDGE_RAMP));
      best = Math.max(best, t * t * (3 - 2 * t));
    }
    // On the ground at its own two ends, where it joins the map.
    const ends = Math.min(1, Math.min(s, length - s) / BRIDGE_END_RUN);
    return round1(BRIDGE_HEIGHT * best * Math.max(0, ends));
  };

  // The stations of the road's points: its drawn points, and round each crossing the ends of the
  // level part and two points down each ramp. No point is put over the crossing itself: it would
  // lie on the road below, and one piece from end to end of the level part is the deck.
  const wanted = [...along];
  for (const c of crossings) {
    for (const offset of [BRIDGE_LEVEL, BRIDGE_LEVEL + BRIDGE_RAMP / 2, BRIDGE_LEVEL + BRIDGE_RAMP]) {
      wanted.push(c - offset, c + offset);
    }
  }
  const stations: number[] = [];
  for (const s of wanted.filter((v) => v >= 0 && v <= length).sort((p, q) => p - q)) {
    const last = stations[stations.length - 1];
    // Too close to the one before: one point is enough. The two ends always stay.
    if (last !== undefined && s - last < 6) {
      if (s === length) stations[stations.length - 1] = length;
      continue;
    }
    stations.push(s);
  }
  if (stations[0] !== 0) stations.unshift(0);
  if (stations[stations.length - 1] !== length) stations.push(length);

  let cur = doc;
  const first = resolveNode(cur, points[0]!.point, points[0]!.nodeId);
  cur = first.doc;
  let prev = first.nodeId;
  for (let k = 1; k < stations.length; k++) {
    const s = stations[k]!;
    let nodeId: string;
    if (k === stations.length - 1) {
      const end = resolveNode(cur, points[points.length - 1]!.point, points[points.length - 1]!.nodeId);
      cur = end.doc;
      nodeId = end.nodeId;
    } else {
      const added = addNode(cur, at(s));
      const height = heightAt(s);
      cur = height > 0 ? { ...added.doc, nodes: added.doc.nodes.map((n) => (n.id === added.node.id ? { ...n, elevation: height } : n)) } : added.doc;
      nodeId = added.node.id;
    }
    if (nodeId !== prev) cur = addRoad(cur, prev, nodeId, road.kind, width).doc;
    prev = nodeId;
  }
  return { doc: cur, notes };
}
