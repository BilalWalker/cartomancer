// Fills the streets of a Document with buildings: the kit's street-frontage
// generator walks along both sides of every street and sets buildings down
// facing it, clear of roads, blocked areas, places and the blocks already
// there. One call is one History step; a second call fills only what is
// still free. Pure: the same Document gives the same buildings.

import { buildFrontage } from "@kit/index.js";
import type { FrontageProfile, StreetChain } from "@kit/index.js";
import type { Document, PropData, Pt, RoadData } from "./types.js";
import { buildingNumberOf, nextBuildingNumber, nextId } from "./ids.js";

/** Roof and wall colours a style chooses from, one pair for each building. */
type Colours = readonly (readonly [string, string])[];

const STEEL: Colours = [
  ["#8fb0cf", "#6588aa"],
  ["#a9c3da", "#7f9dba"],
  ["#7397bd", "#547799"],
  ["#f29a6b", "#cf6f45"],
];
const WARM: Colours = [
  ["#f29a6b", "#cf6f45"],
  ["#f3c98b", "#cfa262"],
  ["#e9866a", "#c2634a"],
  ["#a9c3da", "#7f9dba"],
];
const PASTEL: Colours = [
  ["#f6e3c5", "#d2b98f"],
  ["#f2b79a", "#cc8d70"],
  ["#c5d9ae", "#9bb382"],
  ["#f3d58f", "#cfae66"],
];

/**
 * The building styles the fill offers. "plain" is the first style the maker
 * had: mixed lots in the map's own block colour. The others carry colours:
 * a tall, dense centre; a town of middling height; low houses with gardens
 * between them; and a few small houses far apart.
 */
export const FILL_STYLES = {
  plain: { lot: [16, 26], depth: [14, 20], height: [6, 18], gap: [4, 9], setback: 3, skip: 0.1, split: 0.25 },
  centre: { lot: [28, 44], depth: [24, 32], height: [18, 40], gap: [3, 6], setback: 3, skip: 0.05, split: 0.5, colors: STEEL },
  town: { lot: [22, 34], depth: [18, 26], height: [9, 20], gap: [4, 9], setback: 3, skip: 0.14, split: 0.3, colors: WARM },
  suburb: { lot: [15, 21], depth: [12, 16], height: [5, 8], gap: [10, 20], setback: 5, skip: 0.22, split: 0, houses: true, colors: PASTEL },
  village: { lot: [15, 22], depth: [12, 17], height: [5, 9], gap: [16, 34], setback: 4, skip: 0.3, split: 0, houses: true, colors: PASTEL },
} as const satisfies Record<string, FrontageProfile>;

export type FillStyle = keyof typeof FILL_STYLES;

export const FILL_STYLE_NAMES = Object.keys(FILL_STYLES) as FillStyle[];

export function isFillStyle(value: unknown): value is FillStyle {
  return typeof value === "string" && Object.prototype.hasOwnProperty.call(FILL_STYLES, value);
}

/** The style used when none is asked for. */
export const FILL_PROFILE: FrontageProfile = FILL_STYLES.plain;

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

/** True for a building part the fill made. */
export function isGenerated(prop: PropData): boolean {
  return GENERATED.test(prop.id);
}

function inside(p: Pt, poly: readonly Pt[]): boolean {
  let hit = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i] as Pt;
    const b = poly[j] as Pt;
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) hit = !hit;
  }
  return hit;
}

/** Takes every building the fill made off the map. A map with none gives the same Document. */
export function clearBuildings(doc: Document): { doc: Document; removed: number } {
  const kept = doc.props.filter((p) => !isGenerated(p));
  const removed = new Set(doc.props.filter(isGenerated).map((p) => (GENERATED.exec(p.id) as RegExpExecArray)[1])).size;
  if (removed === 0) return { doc, removed: 0 };
  return { doc: { ...doc, props: kept }, removed };
}

/** One above the largest building number in the map, and at least the counter. */
function nextBuildingNumberAbove(doc: Document): number {
  let base = nextBuildingNumber(doc).k;
  for (const p of doc.props) {
    const k = buildingNumberOf(p.id);
    if (k !== undefined && k + 1 > base) base = k + 1;
  }
  return base;
}

/**
 * Adds buildings of a style along the streets. With `within`, a closed
 * outline, only along the stretches of street inside it, so a map can have a
 * centre of one style and suburbs of another. Returns the same Document, and
 * 0, when no lot is free (or the map has no street a building may face).
 */
export function fillBuildings(
  doc: Document,
  style: FillStyle = "plain",
  within?: readonly Pt[],
): { doc: Document; buildings: number } {
  const profile: FrontageProfile = FILL_STYLES[style];
  const chains = streetChains(doc);
  if (!chains.some((c) => c.frontage)) return { doc, buildings: 0 };
  const { width, height } = doc.size;
  // The first number no building has: counted in a loop, as a map may hold more buildings than a call takes arguments.
  const base = nextBuildingNumberAbove(doc);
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
    profileAt: (x, y) => (within === undefined || inside({ x, y }, within) ? profile : undefined),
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

/** A road nearer than this to a new building turns the building to face along it. */
export const FACE_ROAD_WITHIN = 80;

/**
 * Adds one building in a fill style at a point: as wide, deep and high as a
 * lot of that style (a little more or less, by the new id, so two in a row
 * differ), a house for a style of houses, in one of the style's colours,
 * and turned along the nearest road within `FACE_ROAD_WITHIN`. Nothing is
 * added for a point that is not finite.
 */
export function addStyledBuilding(doc: Document, style: FillStyle, at: Pt): { doc: Document; prop?: PropData } {
  if (!Number.isFinite(at.x) || !Number.isFinite(at.y)) return { doc };
  const profile: FrontageProfile = FILL_STYLES[style];
  const { id, counters } = nextId(doc, "prop");
  // A share from 0 to 1 that the id picks, the same every time.
  let hash = 2166136261;
  for (let k = 0; k < id.length; k++) hash = Math.imul(hash ^ id.charCodeAt(k), 16777619) >>> 0;
  const pick = (range: readonly [number, number], shift: number): number => {
    const share = ((hash >>> shift) & 255) / 255;
    return Math.round((range[0] + (range[1] - range[0]) * share) * 10) / 10;
  };
  const p = {
    x: Math.min(Math.max(at.x, 0), doc.size.width),
    y: Math.min(Math.max(at.y, 0), doc.size.height),
  };
  const rotationDegrees = roadTurnAt(doc, p);
  const prop: PropData = {
    id,
    kind: profile.houses === true ? "house" : "building",
    x: p.x,
    y: p.y,
    width: pick(profile.lot, 0),
    height: pick(profile.depth, 8),
    rotationDegrees,
    blockHeight: pick(profile.height, 16),
  };
  const colours = profile.colors;
  if (colours !== undefined && colours.length > 0) {
    const [roof, walls] = colours[hash % colours.length]!;
    prop.color = roof;
    prop.sideColor = walls;
  }
  return { doc: { ...doc, props: [...doc.props, prop], counters }, prop };
}

/**
 * The turn in degrees of the nearest road within `FACE_ROAD_WITHIN` of a
 * point, so that a building put down there lines up with it; 0 when no road
 * is that near.
 */
export function roadTurnAt(doc: Document, p: Pt): number {
  const nodes = new Map(doc.nodes.map((n) => [n.id, n]));
  let nearest = FACE_ROAD_WITHIN;
  let rotationDegrees = 0;
  for (const road of doc.roads) {
    const a = nodes.get(road.fromNodeId);
    const b = nodes.get(road.toNodeId);
    if (!a || !b) continue;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const length2 = dx * dx + dy * dy;
    if (length2 === 0) continue;
    const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / length2));
    const distance = Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
    if (distance < nearest) {
      nearest = distance;
      rotationDegrees = Math.round(((Math.atan2(dy, dx) * 180) / Math.PI) * 10) / 10;
    }
  }
  return rotationDegrees;
}
