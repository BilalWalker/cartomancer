// Street patterns: whole districts of streets from a few numbers, as street
// plans for `buildRoadNet`. A grid fills a shape with two families of
// straight streets at any angle; a round district is rings about a centre
// with spokes between them. Every street ends on the edge of its shape, so
// when the edge is itself a street (an avenue round the district) the road
// network joins them. Pure: the same input gives the same streets.
import type { RoadKind } from "../types.js";
import { round1 } from "./curve.js";
import type { StreetPlan } from "./road-net.js";

type XY = readonly [number, number];

export interface GridPattern {
  /** Starts the id of every street: `<id>-a3`, `<id>-b0`. */
  id: string;
  /** The closed shape the grid fills, as [x, y] corners. */
  within: readonly XY[];
  /** Round holes in the shape, where another district stands. */
  holes?: readonly { x: number; y: number; r: number }[];
  /** The direction of the first family of streets, in degrees clockwise from east. */
  angleDegrees: number;
  /** The distance between two streets of the first family, and of the second (which crosses it). */
  spacing: readonly [number, number];
  /** A point one street of each family passes through; the middle of the shape when left out. */
  through?: XY;
  kind?: RoadKind;
  width: number;
  /** Every n-th street of each family is a main street of `mainWidth`. None when left out. */
  mainEvery?: number;
  mainWidth?: number;
  /** A stretch shorter than this is left out. Default: the smaller spacing. */
  shortest?: number;
}

export interface RingPattern {
  /** Starts the id of every street: `<id>-ring1`, `<id>-spoke4`. */
  id: string;
  centre: XY;
  /** The radius of each ring, smallest first. */
  radii: readonly number[];
  /** The number of spokes that reach from the innermost ring to the outermost. */
  spokes: number;
  /** Between each two of those, this many shorter spokes that start one ring further out. Default 0. */
  extraSpokes?: number;
  /** The angle of the first spoke, in degrees clockwise from east. Default 0. */
  turnDegrees?: number;
  kind?: RoadKind;
  width: number;
  /** The outermost ring is a main street of this width. Left out: it is as the others. */
  outerWidth?: number;
  /** True: the long spokes run on to the centre and meet there. */
  toCentre?: boolean;
}

const xy = (x: number, y: number): XY => [round1(x), round1(y)];

/** The stretches of the line `p + t * d` that lie inside the shape and outside every hole, as pairs of t. */
function stretches(
  p: XY,
  d: XY,
  within: readonly XY[],
  holes: readonly { x: number; y: number; r: number }[],
): [number, number][] {
  const cuts: number[] = [];
  for (let i = 0; i < within.length; i += 1) {
    const a = within[i] as XY;
    const b = within[(i + 1) % within.length] as XY;
    const ex = b[0] - a[0];
    const ey = b[1] - a[1];
    const cross = d[0] * ey - d[1] * ex;
    if (Math.abs(cross) < 1e-9) continue;
    const t = ((a[0] - p[0]) * ey - (a[1] - p[1]) * ex) / cross;
    const s = ((a[0] - p[0]) * d[1] - (a[1] - p[1]) * d[0]) / cross;
    // Half-open, so a line through a corner counts it once.
    if (s >= 0 && s < 1) cuts.push(t);
  }
  cuts.sort((m, n) => m - n);
  let inside: [number, number][] = [];
  for (let i = 0; i + 1 < cuts.length; i += 2) inside.push([cuts[i] as number, cuts[i + 1] as number]);
  for (const hole of holes) {
    // Where the line is inside the hole: |p + t d - c| < r, with d a unit vector.
    const fx = p[0] - hole.x;
    const fy = p[1] - hole.y;
    const b = fx * d[0] + fy * d[1];
    const disc = b * b - (fx * fx + fy * fy - hole.r * hole.r);
    if (disc <= 0) continue;
    const from = -b - Math.sqrt(disc);
    const to = -b + Math.sqrt(disc);
    const next: [number, number][] = [];
    for (const [a, c] of inside) {
      if (to <= a || from >= c) next.push([a, c]);
      else {
        if (from > a) next.push([a, from]);
        if (to < c) next.push([to, c]);
      }
    }
    inside = next;
  }
  return inside;
}

/**
 * A grid of straight streets inside a shape: one family along
 * `angleDegrees`, one across it. Each street runs from edge to edge of the
 * shape (or of a hole) and is one street plan, so the road network makes a
 * junction wherever two of them cross.
 */
export function gridStreets(pattern: GridPattern): StreetPlan[] {
  const { within } = pattern;
  if (within.length < 3 || !(pattern.spacing[0] > 0) || !(pattern.spacing[1] > 0)) return [];
  const angle = (pattern.angleDegrees * Math.PI) / 180;
  const u: XY = [Math.cos(angle), Math.sin(angle)];
  const v: XY = [-u[1], u[0]];
  const middle: XY =
    pattern.through ??
    ([within.reduce((s, q) => s + q[0], 0) / within.length, within.reduce((s, q) => s + q[1], 0) / within.length] as const);
  const shortest = pattern.shortest ?? Math.min(pattern.spacing[0], pattern.spacing[1]);
  const kind = pattern.kind ?? "side";
  const holes = pattern.holes ?? [];
  const streets: StreetPlan[] = [];
  // Family "a" runs along u and is stepped along v; family "b" the other way.
  for (const [name, along, across, step] of [
    ["a", u, v, pattern.spacing[0]],
    ["b", v, u, pattern.spacing[1]],
  ] as const) {
    let low = Infinity;
    let high = -Infinity;
    for (const q of within) {
      const offset = (q[0] - middle[0]) * across[0] + (q[1] - middle[1]) * across[1];
      low = Math.min(low, offset);
      high = Math.max(high, offset);
    }
    for (let k = Math.ceil(low / step); k * step <= high; k += 1) {
      const p: XY = [middle[0] + across[0] * k * step, middle[1] + across[1] * k * step];
      const main = pattern.mainEvery !== undefined && pattern.mainEvery > 0 && k % pattern.mainEvery === 0;
      stretches(p, along, within, holes).forEach(([from, to], part) => {
        if (to - from < shortest) return;
        streets.push({
          id: `${pattern.id}-${name}${k}${part === 0 ? "" : `-${part}`}`,
          kind: main ? "main" : kind,
          width: main ? (pattern.mainWidth ?? pattern.width) : pattern.width,
          points: [xy(p[0] + along[0] * from, p[1] + along[1] * from), xy(p[0] + along[0] * to, p[1] + along[1] * to)],
        });
      });
    }
  }
  return streets;
}

/**
 * A round district: closed rings about the centre and straight spokes from
 * the innermost ring to the outermost, with shorter spokes between them
 * further out, where the long ones have spread apart.
 */
export function ringStreets(pattern: RingPattern): StreetPlan[] {
  const radii = pattern.radii.filter((r) => r > 0);
  if (radii.length === 0) return [];
  const [cx, cy] = pattern.centre;
  const kind = pattern.kind ?? "side";
  const turn = ((pattern.turnDegrees ?? 0) * Math.PI) / 180;
  const at = (radius: number, angle: number): XY => xy(cx + Math.cos(angle) * radius, cy + Math.sin(angle) * radius);
  const streets: StreetPlan[] = [];
  radii.forEach((radius, i) => {
    const outer = i === radii.length - 1 && pattern.outerWidth !== undefined;
    // Enough points that the smoothed ring stays a circle: one every 30 units, and never under twelve.
    const count = Math.max(12, Math.round((2 * Math.PI * radius) / 30));
    streets.push({
      id: `${pattern.id}-ring${i}`,
      kind: outer ? "main" : kind,
      width: outer ? (pattern.outerWidth as number) : pattern.width,
      closed: true,
      points: Array.from({ length: count }, (_, k) => at(radius, turn + (k / count) * 2 * Math.PI)),
    });
  });
  const outermost = radii[radii.length - 1] as number;
  const innermost = radii[0] as number;
  const spokes = Math.max(0, Math.floor(pattern.spokes));
  const extra = Math.max(0, Math.floor(pattern.extraSpokes ?? 0));
  for (let k = 0; k < spokes; k += 1) {
    const angle = turn + (k / spokes) * 2 * Math.PI;
    if (outermost > innermost || pattern.toCentre === true) {
      streets.push({
        id: `${pattern.id}-spoke${k}`,
        kind,
        width: pattern.width,
        points: [pattern.toCentre === true ? xy(cx, cy) : at(innermost, angle), at(outermost, angle)],
      });
    }
    if (radii.length < 3) continue;
    for (let e = 1; e <= extra; e += 1) {
      const between = angle + ((e / (extra + 1)) * 2 * Math.PI) / spokes;
      streets.push({
        id: `${pattern.id}-spoke${k}-${e}`,
        kind,
        width: pattern.width,
        points: [at(radii[1] as number, between), at(outermost, between)],
      });
    }
  }
  return streets;
}
