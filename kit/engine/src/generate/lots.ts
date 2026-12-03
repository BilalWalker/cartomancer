// Block and lot generator. Where the frontage generator walks along each
// street and sets a row of buildings beside it, this one starts from the
// blocks: every piece of ground the streets enclose. A block is moved in
// from its streets, cut into lots by straight cuts until each lot is small
// enough, and each lot gets one building. So a block is full from edge to
// edge, as a town centre is, whatever its shape.
//
// Seeded and pure: the same input always gives the same town.
import { partHitsPolygon, partSegmentDistance, type BuildingPart } from "./rect.js";
import { createRng } from "./rng.js";
import { distanceToOutline, pointInPolygon, round1, type Point2 } from "./curve.js";
import { MAX_HEIGHT, partCorners, type FrontageProfile } from "./frontage.js";

export interface LotsInput {
  /** The points of the street network. A point with an `elevation` above 0 is on a bridge. */
  nodes: readonly { id: string; x: number; y: number; elevation?: number }[];
  /** The streets between the points. A street with an end on a bridge bounds no block. */
  roads: readonly { fromNodeId: string; toNodeId: string; width: number }[];
  /** Closed outlines of the land. A building stands wholly inside one of them. */
  land: readonly (readonly Point2[])[];
  /** Smallest distance kept between a building and the shore. */
  shoreMargin: number;
  /** Areas no building may touch: water, mountains, parks. */
  keepOut: readonly (readonly Point2[])[];
  /** Circles no building may touch: places and small squares. */
  keepClear: readonly { x: number; y: number; r: number }[];
  /**
   * The profile at a spot, or undefined where nothing is built. `lot` is the
   * greatest width of a lot, `depth` its greatest depth, `gap` the space
   * between two neighbours, `setback` the space between a street's edge and
   * the lots; `split` is not used.
   */
  profileAt: (x: number, y: number) => FrontageProfile | undefined;
  seed: number;
  /** A block larger than this (map units squared) is left open: it is country, not a town block. Default 60000. */
  largestBlock?: number;
}

/** One lot: its outline, and whether a building stands on it. */
export interface BlockLot {
  polygon: Point2[];
  built: boolean;
}

export interface LotsResult {
  parts: BuildingPart[];
  lots: BlockLot[];
  /** The outlines of the blocks that were cut into lots, moved in from their streets. */
  blocks: Point2[][];
}

/** A lot smaller than this, or a building narrower than `MIN_SIDE`, is not built on. */
export const MIN_LOT_AREA = 30;
export const MIN_SIDE = 4;
export const DEFAULT_LARGEST_BLOCK = 60000;
const MIN_HEIGHT = 4;
/** A block is never cut more often than this in a row. */
const MAX_CUTS = 14;

interface Edge {
  a: Point2;
  b: Point2;
  /** How far the block is moved in from this edge. */
  half: number;
}

function areaOf(polygon: readonly Point2[]): number {
  let sum = 0;
  for (let i = 0; i < polygon.length; i += 1) {
    const a = polygon[i] as Point2;
    const b = polygon[(i + 1) % polygon.length] as Point2;
    sum += a.x * b.y - b.x * a.y;
  }
  return sum / 2;
}

function centreOf(polygon: readonly Point2[]): Point2 {
  let x = 0;
  let y = 0;
  for (const p of polygon) {
    x += p.x;
    y += p.y;
  }
  return { x: x / polygon.length, y: y / polygon.length };
}

/**
 * The blocks of a street network: for each piece of ground the streets
 * enclose, its corners in order with the street along each side. A street
 * that ends inside a block (a dead end) is listed in `inner`, not in the
 * outline. The ground outside every street is no block.
 */
export function findBlocks(
  nodes: LotsInput["nodes"],
  roads: LotsInput["roads"],
): { outline: Point2[]; widths: number[]; inner: Edge[] }[] {
  const at = new Map(nodes.map((n) => [n.id, n]));
  const raised = (id: string): boolean => (at.get(id)?.elevation ?? 0) > 0;
  const next = new Map<string, { to: string; width: number; angle: number }[]>();
  const link = (from: string, to: string, width: number): void => {
    const a = at.get(from);
    const b = at.get(to);
    if (a === undefined || b === undefined) return;
    if (a.x === b.x && a.y === b.y) return;
    let list = next.get(from);
    if (list === undefined) {
      list = [];
      next.set(from, list);
    }
    const known = list.find((e) => e.to === to);
    if (known !== undefined) {
      known.width = Math.max(known.width, width);
      return;
    }
    list.push({ to, width, angle: Math.atan2(b.y - a.y, b.x - a.x) });
  };
  for (const road of roads) {
    if (raised(road.fromNodeId) || raised(road.toNodeId)) continue;
    link(road.fromNodeId, road.toNodeId, road.width);
    link(road.toNodeId, road.fromNodeId, road.width);
  }
  for (const list of next.values()) list.sort((p, q) => p.angle - q.angle);

  const seen = new Set<string>();
  const blocks: { outline: Point2[]; widths: number[]; inner: Edge[] }[] = [];
  for (const [start, list] of next) {
    for (const first of list) {
      if (seen.has(`${start}>${first.to}`)) continue;
      // Walk the face to the one side of this street: at each point take the next street round.
      const ids: string[] = [];
      const widths: number[] = [];
      let from = start;
      let edge = first;
      let guard = 0;
      for (;;) {
        seen.add(`${from}>${edge.to}`);
        ids.push(from);
        widths.push(edge.width);
        const around = next.get(edge.to) as { to: string; width: number; angle: number }[];
        const back = around.findIndex((e) => e.to === from);
        const turn = around[(back - 1 + around.length) % around.length] as { to: string; width: number; angle: number };
        from = edge.to;
        edge = turn;
        guard += 1;
        if ((from === start && edge === first) || guard > 100000) break;
      }
      // Dead ends: a street walked out and straight back. They leave the outline.
      const inner: Edge[] = [];
      let changed = true;
      while (changed && ids.length >= 3) {
        changed = false;
        for (let i = 0; i < ids.length; i += 1) {
          const before = ids[(i - 1 + ids.length) % ids.length];
          const after = ids[(i + 1) % ids.length];
          if (before !== after) continue;
          const tip = at.get(ids[i] as string) as Point2;
          const foot = at.get(before as string) as Point2;
          inner.push({ a: { x: foot.x, y: foot.y }, b: { x: tip.x, y: tip.y }, half: (widths[i] as number) / 2 });
          // Take out the tip and the second visit of the foot, with the two sides that met at the tip.
          const j = (i + 1) % ids.length;
          const high = Math.max(i, j);
          const low = Math.min(i, j);
          ids.splice(high, 1);
          widths.splice(high, 1);
          ids.splice(low, 1);
          widths.splice(low, 1);
          changed = true;
          break;
        }
      }
      if (ids.length < 3) continue;
      const outline = ids.map((id) => {
        const n = at.get(id) as Point2;
        return { x: n.x, y: n.y };
      });
      // With this walk the enclosed faces run one way round and the outside the other.
      if (areaOf(outline) <= 0) continue;
      blocks.push({ outline, widths, inner });
    }
  }
  return blocks;
}

/**
 * Moves each side of a block inwards by its own distance and joins the moved
 * sides again. Returns undefined when nothing is left (a block narrower than
 * its streets and setbacks).
 */
export function insetBlock(outline: readonly Point2[], distances: readonly number[]): Point2[] | undefined {
  const n = outline.length;
  if (n < 3) return undefined;
  const side = areaOf(outline) >= 0 ? 1 : -1;
  const lines: { p: Point2; d: Point2 }[] = [];
  for (let i = 0; i < n; i += 1) {
    const a = outline[i] as Point2;
    const b = outline[(i + 1) % n] as Point2;
    const length = Math.hypot(b.x - a.x, b.y - a.y);
    if (!(length > 0)) continue;
    const d = { x: (b.x - a.x) / length, y: (b.y - a.y) / length };
    // The normal that points into the block.
    const inward = { x: -d.y * side, y: d.x * side };
    const by = distances[i] as number;
    lines.push({ p: { x: a.x + inward.x * by, y: a.y + inward.y * by }, d });
  }
  if (lines.length < 3) return undefined;
  const moved: Point2[] = [];
  for (let i = 0; i < lines.length; i += 1) {
    const before = lines[(i - 1 + lines.length) % lines.length] as { p: Point2; d: Point2 };
    const here = lines[i] as { p: Point2; d: Point2 };
    const cross = before.d.x * here.d.y - before.d.y * here.d.x;
    if (Math.abs(cross) < 0.05) {
      // Nearly one line: the start of this side, moved, is the corner.
      moved.push(here.p);
      continue;
    }
    const t = ((here.p.x - before.p.x) * here.d.y - (here.p.y - before.p.y) * here.d.x) / cross;
    moved.push({ x: before.p.x + before.d.x * t, y: before.p.y + before.d.y * t });
  }
  // A side that now runs the other way has been swallowed by its neighbours: in a block of few
  // sides nothing is left, in one of many (a curved street) the side is short and is dropped.
  const swallowed = lines.map((line, i) => {
    const a = moved[i] as Point2;
    const b = moved[(i + 1) % moved.length] as Point2;
    return (b.x - a.x) * line.d.x + (b.y - a.y) * line.d.y < 0;
  });
  const lost = swallowed.filter(Boolean).length;
  let result = moved;
  if (lost > 0) {
    if (lines.length <= 4 || lost * 2 >= lines.length) return undefined;
    result = moved.filter((_, i) => !swallowed[i] && !swallowed[(i - 1 + moved.length) % moved.length]);
  }
  // A corner thrown outside the block is dropped too.
  result = result.filter((p) => pointInPolygon(p, outline));
  if (result.length < 3 || areaOf(result) * side <= MIN_LOT_AREA) return undefined;
  return result;
}

/** The part of a polygon on the side of the line through `p` where `(q - p) . n >= 0`. */
function clipHalf(polygon: readonly Point2[], p: Point2, n: Point2): Point2[] {
  const out: Point2[] = [];
  const sideOf = (q: Point2): number => (q.x - p.x) * n.x + (q.y - p.y) * n.y;
  for (let i = 0; i < polygon.length; i += 1) {
    const a = polygon[i] as Point2;
    const b = polygon[(i + 1) % polygon.length] as Point2;
    const sa = sideOf(a);
    const sb = sideOf(b);
    if (sa >= 0) out.push(a);
    if ((sa > 0 && sb < 0) || (sa < 0 && sb > 0)) {
      const t = sa / (sa - sb);
      out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
    }
  }
  return out;
}

/** The direction of the longest side of a polygon, and the polygon's extent along it and across it. */
function frameOf(polygon: readonly Point2[]): { u: Point2; v: Point2; minU: number; maxU: number; minV: number; maxV: number } {
  let u = { x: 1, y: 0 };
  let longest = 0;
  for (let i = 0; i < polygon.length; i += 1) {
    const a = polygon[i] as Point2;
    const b = polygon[(i + 1) % polygon.length] as Point2;
    const length = Math.hypot(b.x - a.x, b.y - a.y);
    if (length > longest) {
      longest = length;
      u = { x: (b.x - a.x) / length, y: (b.y - a.y) / length };
    }
  }
  const v = { x: -u.y, y: u.x };
  let minU = Infinity;
  let maxU = -Infinity;
  let minV = Infinity;
  let maxV = -Infinity;
  for (const p of polygon) {
    const pu = p.x * u.x + p.y * u.y;
    const pv = p.x * v.x + p.y * v.y;
    minU = Math.min(minU, pu);
    maxU = Math.max(maxU, pu);
    minV = Math.min(minV, pv);
    maxV = Math.max(maxV, pv);
  }
  return { u, v, minU, maxU, minV, maxV };
}

/**
 * Cuts a block into lots: while a piece is wider than `width` or deeper
 * than `depth` (measured along and across its own longest side), it is cut
 * in two by a straight line near its middle, across the measure that is
 * too long by more.
 */
export function cutIntoLots(block: readonly Point2[], width: number, depth: number, random: () => number): Point2[][] {
  const lots: Point2[][] = [];
  const cut = (piece: Point2[], level: number): void => {
    if (piece.length < 3 || Math.abs(areaOf(piece)) < MIN_LOT_AREA) return;
    const f = frameOf(piece);
    const alongU = f.maxU - f.minU;
    const alongV = f.maxV - f.minV;
    // The longer measure of a lot may be its width or its depth: a lot can lie either way.
    const long = Math.max(alongU, alongV);
    const short = Math.min(alongU, alongV);
    const limitLong = Math.max(width, depth);
    const limitShort = Math.min(width, depth);
    if ((long <= limitLong && short <= limitShort) || level >= MAX_CUTS) {
      lots.push(piece);
      return;
    }
    const cutLong = long / limitLong >= short / limitShort;
    const acrossU = cutLong === alongU >= alongV;
    const share = 0.5 + (random() - 0.5) * 0.24;
    const axis = acrossU ? f.u : f.v;
    const at = acrossU ? f.minU + alongU * share : f.minV + alongV * share;
    const p = { x: axis.x * at, y: axis.y * at };
    cut(clipHalf(piece, p, axis), level + 1);
    cut(clipHalf(piece, p, { x: -axis.x, y: -axis.y }), level + 1);
  };
  cut([...block], 0);
  return lots;
}

/** Fills every block of the street network with lots and buildings. */
export function buildBlockLots(input: LotsInput): LotsResult {
  const rng = createRng(input.seed);
  const between = (range: readonly [number, number]): number => range[0] + rng() * (range[1] - range[0]);
  const largest = input.largestBlock ?? DEFAULT_LARGEST_BLOCK;
  const parts: BuildingPart[] = [];
  const lots: BlockLot[] = [];
  const blocks: Point2[][] = [];
  let count = 0;

  for (const found of findBlocks(input.nodes, input.roads)) {
    if (Math.abs(areaOf(found.outline)) > largest) continue;
    const centre = centreOf(found.outline);
    const blockProfile = input.profileAt(centre.x, centre.y);
    if (blockProfile === undefined) continue;
    const block = insetBlock(
      found.outline,
      found.widths.map((w) => w / 2 + blockProfile.setback),
    );
    if (block === undefined) continue;
    blocks.push(block);
    // Every street round the block and every dead end inside it: no building comes nearer than its edge.
    const streets: Edge[] = [
      ...found.outline.map((a, i) => ({
        a,
        b: found.outline[(i + 1) % found.outline.length] as Point2,
        half: (found.widths[i] as number) / 2,
      })),
      ...found.inner,
    ];
    for (const polygon of cutIntoLots(block, between(blockProfile.lot), between(blockProfile.depth), rng)) {
      const middle = centreOf(polygon);
      const profile = input.profileAt(middle.x, middle.y);
      const lot: BlockLot = { polygon, built: false };
      lots.push(lot);
      if (profile === undefined || rng() < profile.skip) continue;
      const f = frameOf(polygon);
      const gap = between(profile.gap);
      let width = f.maxU - f.minU - gap;
      let depth = f.maxV - f.minV - gap;
      const cu = (f.minU + f.maxU) / 2;
      const cv = (f.minV + f.maxV) / 2;
      const x = f.u.x * cu + f.v.x * cv;
      const y = f.u.y * cu + f.v.y * cv;
      const rotationDegrees = (Math.atan2(f.u.y, f.u.x) * 180) / Math.PI;
      const pair = profile.colors === undefined || profile.colors.length === 0 ? undefined : profile.colors[Math.floor(rng() * profile.colors.length)];
      const height = Math.min(MAX_HEIGHT, Math.max(MIN_HEIGHT, between(profile.height)));
      let part: BuildingPart | undefined;
      // A lot that is not a rectangle: the building shrinks until it stands inside it.
      for (let attempt = 0; attempt < 8 && width >= MIN_SIDE && depth >= MIN_SIDE; attempt += 1) {
        const candidate: BuildingPart = {
          id: `lot-${count}`,
          kind: profile.houses === true ? "house" : "building",
          x: round1(x),
          y: round1(y),
          width: round1(width),
          height: round1(depth),
          rotationDegrees: round1(rotationDegrees),
          blockHeight: round1(height),
          ...(pair === undefined ? {} : { color: pair[0], sideColor: pair[1] }),
        };
        const corners = partCorners(candidate);
        const inside = corners.every((c) => pointInPolygon(c, polygon));
        if (inside) {
          part = candidate;
          break;
        }
        width *= 0.86;
        depth *= 0.86;
      }
      if (part === undefined) continue;
      const corners = partCorners(part);
      const home = input.land.find((outline) => corners.every((c) => pointInPolygon(c, outline)));
      if (home === undefined) continue;
      if (corners.some((c) => distanceToOutline(c, home) < input.shoreMargin)) continue;
      const placed = part;
      if (streets.some((s) => partSegmentDistance(placed, s.a, s.b) < s.half + profile.setback * 0.5)) continue;
      if (input.keepClear.some((c) => partSegmentDistance(placed, c, c) < c.r)) continue;
      if (input.keepOut.some((area) => partHitsPolygon(placed, area))) continue;
      parts.push(part);
      lot.built = true;
      count += 1;
    }
  }
  return { parts, lots, blocks };
}
