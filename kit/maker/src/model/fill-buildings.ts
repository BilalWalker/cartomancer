// Fills the streets of a Document with buildings: the kit's street-frontage
// generator walks along both sides of every street and sets buildings down
// facing it, clear of roads, blocked areas, places and the blocks already
// there. One call is one History step; a second call fills only what is
// still free. Pure: the same Document gives the same buildings.

import { buildFrontage } from "@kit/index.js";
import type { FrontageProfile, StreetChain } from "@kit/index.js";
import type { Document, PropData, Pt, RoadData } from "./types.js";

/** The buildings a street gets: lots of mixed width, low to middling height, small gaps. */
export const FILL_PROFILE: FrontageProfile = {
  lot: [16, 26],
  depth: [14, 20],
  height: [6, 18],
  gap: [4, 9],
  setback: 3,
  skip: 0.1,
  split: 0.25,
};

/** No building stands nearer the edge of the map than this. */
const EDGE_MARGIN = 6;
/** No building touches this circle round a place. */
const PLACE_CLEAR = 10;

/** The id of a generated building part: "bld-", the building's number, the part's number. */
const GENERATED = /^bld-(\d+)-\d+$/;

function corners(prop: PropData): Pt[] {
  const rad = (prop.rotationDegrees * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const hw = prop.width / 2;
  const hh = prop.height / 2;
  return [
    [-hw, -hh],
    [hw, -hh],
    [hw, hh],
    [-hw, hh],
  ].map(([x, y]) => ({ x: prop.x + (x as number) * cos - (y as number) * sin, y: prop.y + (x as number) * sin + (y as number) * cos }));
}

/**
 * The streets of the Document as chains: roads of one kind and width that
 * follow one another through nodes where nothing else meets are one street,
 * so a curved road, which is many short pieces, is walked as one line.
 */
export function streetChains(doc: Document): StreetChain[] {
  const at = new Map(doc.nodes.map((n) => [n.id, n]));
  const touching = new Map<string, RoadData[]>();
  for (const road of doc.roads) {
    for (const id of [road.fromNodeId, road.toNodeId]) touching.set(id, [...(touching.get(id) ?? []), road]);
  }
  const used = new Set<string>();
  const alike = (a: RoadData, b: RoadData): boolean => a.kind === b.kind && a.width === b.width;
  /** The road that carries the street on through `nodeId`, when exactly one other like road meets there. */
  const onward = (road: RoadData, nodeId: string): RoadData | undefined => {
    const here = touching.get(nodeId) ?? [];
    if (here.length !== 2) return undefined;
    const other = here[0] === road ? here[1] : here[0];
    return other !== undefined && other !== road && !used.has(other.id) && alike(road, other) ? other : undefined;
  };
  const chains: StreetChain[] = [];
  for (const first of doc.roads) {
    if (used.has(first.id)) continue;
    used.add(first.id);
    const ids = [first.fromNodeId, first.toNodeId];
    for (const forward of [true, false]) {
      let road = first;
      for (;;) {
        const end = forward ? (ids[ids.length - 1] as string) : (ids[0] as string);
        const next = onward(road, end);
        if (next === undefined) break;
        used.add(next.id);
        const far = next.fromNodeId === end ? next.toNodeId : next.fromNodeId;
        if (forward) ids.push(far);
        else ids.unshift(far);
        road = next;
      }
    }
    const points = ids.map((id) => at.get(id)).filter((n): n is NonNullable<typeof n> => n !== undefined);
    if (points.length < 2) continue;
    chains.push({
      id: first.id,
      kind: first.kind,
      width: first.width,
      frontage: first.kind === "main" || first.kind === "side",
      points: points.map((n) => ({ x: n.x, y: n.y })),
    });
  }
  return chains;
}

/**
 * Adds buildings along the streets. Returns the same Document, and 0, when
 * no lot is free (or the map has no street a building may face).
 */
export function fillBuildings(doc: Document): { doc: Document; buildings: number } {
  const chains = streetChains(doc);
  if (!chains.some((c) => c.frontage)) return { doc, buildings: 0 };
  const { width, height } = doc.size;
  const numbers = doc.props.map((p) => GENERATED.exec(p.id)).filter((m) => m !== null).map((m) => Number(m[1]));
  const base = Math.max(Math.floor(doc.counters.building), ...numbers.map((n) => n + 1), 1);
  const parts = buildFrontage({
    chains,
    land: [
      [
        { x: 0, y: 0 },
        { x: width, y: 0 },
        { x: width, y: height },
        { x: 0, y: height },
      ],
    ],
    shoreMargin: EDGE_MARGIN,
    // Blocked areas, and every block or building already on the map.
    keepOut: [...doc.blockedAreas.map((a) => a.polygon), ...doc.props.filter((p) => p.width > 0 && p.height > 0).map(corners)],
    keepClear: doc.places.map((p) => ({ x: p.x, y: p.y, r: PLACE_CLEAR })),
    profileAt: () => FILL_PROFILE,
    seed: base,
  });
  if (parts.length === 0) return { doc, buildings: 0 };
  // The generator numbers its buildings from 0: "b<building>-<part>".
  const props: PropData[] = [];
  let last = -1;
  for (const part of parts) {
    const match = /^b(\d+)-(\d+)$/.exec(part.id);
    if (match === null) continue;
    const building = Number(match[1]);
    last = Math.max(last, building);
    props.push({ ...part, id: ["bld", base + building, match[2]].join("-") });
  }
  return {
    doc: { ...doc, props: [...doc.props, ...props], counters: { ...doc.counters, building: base + last + 1 } },
    buildings: last + 1,
  };
}
