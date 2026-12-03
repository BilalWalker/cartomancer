// Street-frontage building generator. It walks along both sides of every
// street of any road network and sets buildings down facing the street,
// each one turned to the street's direction where it stands. What a building
// looks like (lot size, height, gaps) comes from a profile the map gives for
// each spot, so a dense centre and low suburbs come from the same code.
// Seeded and pure: the same input always gives the same town.
import { partHitsPolygon, partSegmentDistance, type BuildingPart } from "./rect.js";
import { createRng } from "./rng.js";
import { distanceToOutline, lengthOf, pointAlong, pointInPolygon, round1, type Point2 } from "./curve.js";
import type { StreetChain } from "./road-net.js";

export interface FrontageProfile {
  /** Lot width along the street, low and high. */
  lot: readonly [number, number];
  /** Lot depth away from the street. */
  depth: readonly [number, number];
  /** Building height in the tilted view. */
  height: readonly [number, number];
  /** Space left between two neighbours along the street. */
  gap: readonly [number, number];
  /** Space between the road edge and the building. */
  setback: number;
  /** Chance from 0 to 1 that a lot stays empty. */
  skip: number;
  /** Chance from 0 to 1 that a building has two parts of different height. */
  split: number;
  /** True where the buildings are houses. */
  houses?: boolean;
  /** Roof and wall colours to choose from, one pair for each building. None: the map style's colours. */
  colors?: readonly (readonly [string, string])[];
}

export interface FrontageInput {
  chains: readonly StreetChain[];
  /** Closed outlines of the land. A building stands wholly inside one of them. */
  land: readonly (readonly Point2[])[];
  /** Smallest distance kept between a building and the shore. */
  shoreMargin: number;
  /** Areas no building may touch: water, mountains, parks. */
  keepOut: readonly (readonly Point2[])[];
  /** Circles no building may touch: places and small squares. */
  keepClear: readonly { x: number; y: number; r: number }[];
  /** The profile at a spot, or undefined where nothing is built. */
  profileAt: (x: number, y: number) => FrontageProfile | undefined;
  seed: number;
}

/** Space kept between a building and the edge of any road, and between two buildings. */
export const ROAD_MARGIN = 2;
export const NEIGHBOUR_MARGIN = 1.5;
export const MAX_HEIGHT = 40;
const MIN_HEIGHT = 4;
/** How far the walk moves on when a lot does not fit. */
const RETRY_STEP = 5;
const CELL = 64;

interface Segment {
  a: Point2;
  b: Point2;
  half: number;
}

/** An item whose box overlaps more cells than this is kept apart, not written into every cell. */
const MAX_CELLS_PER_ITEM = 4096;

function cellsAcross(low: number, high: number): number {
  return Math.floor(high / CELL) - Math.floor(low / CELL) + 1;
}

class Grid<T> {
  private readonly cells = new Map<string, { cx: number; cy: number; items: T[] }>();
  /** Items of enormous size (a street a million units long or wide): found by every search. */
  private readonly wide: T[] = [];

  add(minX: number, minY: number, maxX: number, maxY: number, item: T): void {
    if (!(cellsAcross(minX, maxX) * cellsAcross(minY, maxY) <= MAX_CELLS_PER_ITEM)) {
      this.wide.push(item);
      return;
    }
    for (let cx = Math.floor(minX / CELL); cx <= Math.floor(maxX / CELL); cx += 1) {
      for (let cy = Math.floor(minY / CELL); cy <= Math.floor(maxY / CELL); cy += 1) {
        const key = `${cx},${cy}`;
        const cell = this.cells.get(key);
        if (cell === undefined) this.cells.set(key, { cx, cy, items: [item] });
        else cell.items.push(item);
      }
    }
  }

  near(minX: number, minY: number, maxX: number, maxY: number): Set<T> {
    const found = new Set<T>(this.wide);
    const x0 = Math.floor(minX / CELL);
    const x1 = Math.floor(maxX / CELL);
    const y0 = Math.floor(minY / CELL);
    const y1 = Math.floor(maxY / CELL);
    if (!((x1 - x0 + 1) * (y1 - y0 + 1) <= this.cells.size)) {
      // A box over more cells than are filled: walk the filled cells instead.
      for (const cell of this.cells.values()) {
        if (cell.cx < x0 || cell.cx > x1 || cell.cy < y0 || cell.cy > y1) continue;
        for (const item of cell.items) found.add(item);
      }
      return found;
    }
    for (let cx = x0; cx <= x1; cx += 1) {
      for (let cy = y0; cy <= y1; cy += 1) {
        for (const item of this.cells.get(`${cx},${cy}`)?.items ?? []) found.add(item);
      }
    }
    return found;
  }
}

/** The four corners of a part's footprint in the world. */
export function partCorners(part: BuildingPart): Point2[] {
  const rad = (part.rotationDegrees * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const hw = part.width / 2;
  const hh = part.height / 2;
  return [
    [-hw, -hh],
    [hw, -hh],
    [hw, hh],
    [-hw, hh],
  ].map(([lx, ly]) => ({
    x: part.x + (lx as number) * cos - (ly as number) * sin,
    y: part.y + (lx as number) * sin + (ly as number) * cos,
  }));
}

/** True when two footprints are closer than `margin` (separating-axis test on turned rectangles). */
export function partsTouch(a: BuildingPart, b: BuildingPart, margin: number): boolean {
  const ca = partCorners(a);
  const cb = partCorners(b);
  for (const corners of [ca, cb]) {
    for (let i = 0; i < 2; i += 1) {
      const p = corners[i] as Point2;
      const q = corners[i + 1] as Point2;
      const len = Math.hypot(q.x - p.x, q.y - p.y) || 1;
      const ax = (q.x - p.x) / len;
      const ay = (q.y - p.y) / len;
      let minA = Infinity;
      let maxA = -Infinity;
      let minB = Infinity;
      let maxB = -Infinity;
      for (const c of ca) {
        const v = c.x * ax + c.y * ay;
        minA = Math.min(minA, v);
        maxA = Math.max(maxA, v);
      }
      for (const c of cb) {
        const v = c.x * ax + c.y * ay;
        minB = Math.min(minB, v);
        maxB = Math.max(maxB, v);
      }
      if (maxA + margin <= minB || maxB + margin <= minA) return false;
    }
  }
  return true;
}

function boundsOf(points: readonly Point2[]): [number, number, number, number] {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of points) {
    minX = Math.min(minX, p.x);
    minY = Math.min(minY, p.y);
    maxX = Math.max(maxX, p.x);
    maxY = Math.max(maxY, p.y);
  }
  return [minX, minY, maxX, maxY];
}

/** One lot the walk found space for: its footprint, and whether a building stands on it. */
export interface Lot {
  x: number;
  y: number;
  width: number;
  depth: number;
  rotationDegrees: number;
  built: boolean;
  houses: boolean;
}

/** Builds the building parts along every street that allows frontage. */
export function buildFrontage(input: FrontageInput): BuildingPart[] {
  return buildFrontageLots(input).parts;
}

/** The building parts, and every lot the walk found space for (built on or left empty). */
export function buildFrontageLots(input: FrontageInput): { parts: BuildingPart[]; lots: Lot[] } {
  const lots: Lot[] = [];
  const rng = createRng(input.seed);
  const between = (range: readonly [number, number]): number => range[0] + rng() * (range[1] - range[0]);

  const roads = new Grid<Segment>();
  for (const chain of input.chains) {
    for (let i = 1; i < chain.points.length; i += 1) {
      const a = chain.points[i - 1] as Point2;
      const b = chain.points[i] as Point2;
      const half = chain.width / 2 + ROAD_MARGIN;
      roads.add(Math.min(a.x, b.x) - half, Math.min(a.y, b.y) - half, Math.max(a.x, b.x) + half, Math.max(a.y, b.y) + half, {
        a,
        b,
        half,
      });
    }
  }
  const placed = new Grid<BuildingPart>();
  const parts: BuildingPart[] = [];

  const fits = (lot: BuildingPart): boolean => {
    const corners = partCorners(lot);
    const [minX, minY, maxX, maxY] = boundsOf(corners);
    const home = input.land.find((outline) => corners.every((c) => pointInPolygon(c, outline)));
    if (home === undefined) return false;
    if (corners.some((c) => distanceToOutline(c, home) < input.shoreMargin)) return false;
    for (const segment of roads.near(minX, minY, maxX, maxY)) {
      if (partSegmentDistance(lot, segment.a, segment.b) < segment.half) return false;
    }
    for (const circle of input.keepClear) {
      if (partSegmentDistance(lot, circle, circle) < circle.r) return false;
    }
    for (const area of input.keepOut) {
      if (partHitsPolygon(lot, area)) return false;
    }
    for (const other of placed.near(minX - NEIGHBOUR_MARGIN, minY - NEIGHBOUR_MARGIN, maxX + NEIGHBOUR_MARGIN, maxY + NEIGHBOUR_MARGIN)) {
      if (partsTouch(lot, other, NEIGHBOUR_MARGIN)) return false;
    }
    return true;
  };

  let count = 0;
  for (const chain of input.chains) {
    if (!chain.frontage || chain.points.length < 2) continue;
    const length = lengthOf(chain.points);
    for (const side of [1, -1] as const) {
      let s = 4 + rng() * 10;
      while (s < length - 6) {
        const probe = pointAlong(chain.points, s);
        const profile = input.profileAt(probe.x, probe.y);
        if (profile === undefined) {
          s += RETRY_STEP * 2;
          continue;
        }
        const width = Math.round(between(profile.lot));
        const depth = Math.round(between(profile.depth));
        const at = pointAlong(chain.points, s + width / 2);
        const nx = -Math.sin(at.angle) * side;
        const ny = Math.cos(at.angle) * side;
        const out = chain.width / 2 + profile.setback + depth / 2;
        const degrees = round1(((((at.angle * 180) / Math.PI + (side === 1 ? 0 : 180)) % 360) + 360) % 360);
        const lot: BuildingPart = {
          id: `b${count}-0`,
          kind: "building",
          x: round1(at.x + nx * out),
          y: round1(at.y + ny * out),
          width,
          height: depth,
          rotationDegrees: degrees,
          blockHeight: MIN_HEIGHT,
        };
        const skip = rng() < profile.skip;
        const split = rng();
        const tall = Math.min(MAX_HEIGHT, Math.max(MIN_HEIGHT, round1(between(profile.height))));
        const share = 0.42 + rng() * 0.2;
        const lower = Math.max(MIN_HEIGHT, round1(tall * (0.4 + rng() * 0.3)));
        const acrossWidth = rng() < 0.5;
        const pick = rng();
        if (s + width > length - 2 || !fits(lot)) {
          s += RETRY_STEP;
          continue;
        }
        s += width + between(profile.gap);
        lots.push({ x: lot.x, y: lot.y, width, depth, rotationDegrees: degrees, built: !skip, houses: profile.houses === true });
        if (skip) {
          // An empty lot still keeps its ground: nothing else is built on it.
          const [minX, minY, maxX, maxY] = boundsOf(partCorners(lot));
          placed.add(minX, minY, maxX, maxY, lot);
          continue;
        }
        const kindOf = (h: number): BuildingPart["kind"] =>
          profile.houses === true ? "house" : h >= 28 ? "tower" : "building";
        const made: BuildingPart[] = [];
        if (split < profile.split && width >= 14 && depth >= 14) {
          // Two parts side by side in the lot's own frame: x along the street, y away from it.
          const rad = (degrees * Math.PI) / 180;
          const place = (lx: number, ly: number, w: number, d: number, h: number, index: number): BuildingPart => ({
            id: `b${count}-${index}`,
            kind: kindOf(h),
            x: round1(lot.x + lx * Math.cos(rad) - ly * Math.sin(rad)),
            y: round1(lot.y + lx * Math.sin(rad) + ly * Math.cos(rad)),
            width: w,
            height: d,
            rotationDegrees: degrees,
            blockHeight: h,
          });
          if (acrossWidth) {
            const w1 = Math.round(width * share);
            made.push(place(-width / 2 + w1 / 2, 0, w1, depth, tall, 0));
            made.push(place(width / 2 - (width - w1) / 2, 0, width - w1, depth, lower, 1));
          } else {
            const d1 = Math.round(depth * share);
            made.push(place(0, -depth / 2 + d1 / 2, width, d1, lower, 0));
            made.push(place(0, depth / 2 - (depth - d1) / 2, width, depth - d1, tall, 1));
          }
        } else {
          made.push({ ...lot, kind: kindOf(tall), blockHeight: tall });
        }
        const pair = profile.colors?.[Math.floor(pick * profile.colors.length)];
        if (pair !== undefined) {
          for (const part of made) {
            part.color = pair[0];
            part.sideColor = pair[1];
          }
        }
        const [minX, minY, maxX, maxY] = boundsOf(partCorners(lot));
        placed.add(minX, minY, maxX, maxY, lot);
        parts.push(...made);
        count += 1;
      }
    }
  }
  return { parts, lots };
}
