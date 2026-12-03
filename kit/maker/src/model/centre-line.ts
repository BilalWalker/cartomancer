// The centre line of a street. A road may carry a thin line along its
// middle in a colour of its own (`centerLine` in the map file). A curved
// road is many short pieces, so the line is given to the whole street the
// chosen road is part of, never to one piece alone.

import { isGroundColour } from "./ground.js";
import type { Document, RoadData } from "./types.js";

/** The colour a new centre line starts with. */
export const CENTRE_LINE_COLOUR = "#f2b84b";

/**
 * The ids of the roads of the street `roadId` is part of: the road itself
 * and the roads of the same kind and width that follow it, in both
 * directions, through points where nothing else meets. An unknown road
 * gives an empty list.
 */
export function streetOf(doc: Document, roadId: string): string[] {
  const first = doc.roads.find((r) => r.id === roadId);
  if (first === undefined) return [];
  const touching = new Map<string, RoadData[]>();
  for (const road of doc.roads) {
    for (const id of [road.fromNodeId, road.toNodeId]) touching.set(id, [...(touching.get(id) ?? []), road]);
  }
  const street = new Set<string>([first.id]);
  for (const start of [first.fromNodeId, first.toNodeId]) {
    let road = first;
    let end = start;
    for (;;) {
      const here: RoadData[] = touching.get(end) ?? [];
      if (here.length !== 2) break;
      const next = here[0] === road ? here[1] : here[0];
      if (next === undefined || street.has(next.id) || next.kind !== road.kind || next.width !== road.width) break;
      street.add(next.id);
      end = next.fromNodeId === end ? next.toNodeId : next.fromNodeId;
      road = next;
    }
  }
  return doc.roads.filter((r) => street.has(r.id)).map((r) => r.id);
}

/** The colour of the centre line of a road, or null when it has none. */
export function centreLineOf(doc: Document, roadId: string): string | null {
  const line = doc.roads.find((r) => r.id === roadId)?.centerLine;
  return typeof line === "string" && line !== "" ? line : null;
}

export type CentreLineResult = { doc: Document; roads: number } | { doc: Document; error: "bad-colour" };

/**
 * Gives the whole street of `roadId` a centre line in `colour` (`#rrggbb`),
 * or takes the line away with `null`. `roads` is how many roads changed;
 * when none did, or the road is unknown, the Document is the same one.
 */
export function setCentreLine(doc: Document, roadId: string, colour: string | null): CentreLineResult {
  if (colour !== null && !isGroundColour(colour)) return { doc, error: "bad-colour" };
  const wanted = colour === null ? undefined : colour.toLowerCase();
  const street = new Set(streetOf(doc, roadId));
  let changed = 0;
  const roads = doc.roads.map((road) => {
    if (!street.has(road.id) || road.centerLine === wanted) return road;
    changed += 1;
    const { centerLine: _old, ...plain } = road;
    return wanted === undefined ? plain : { ...plain, centerLine: wanted };
  });
  return changed === 0 ? { doc, roads: 0 } : { doc: { ...doc, roads }, roads: changed };
}
