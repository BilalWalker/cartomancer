// The raised blocks of a map as triangles for a graphics card: every wall
// and roof as flat-coloured triangles in map coordinates with a height. Pure
// code: it reads props and colours and returns arrays. The colours are the
// ones `drawRaisedBlocks` fills with (the block's own or the style's, a wall
// lit by the sun when `shading` is on, a gabled roof on a house when `roofs`
// is on), so the two ways of drawing show the same town.

import type { BuildingShape, PropData } from "../types.js";
import {
  PITCHED_ROOF_KIND,
  SHADOW_DIRECTION,
  SHADOW_LENGTH_FRACTION,
  SUN_DIRECTION,
  roofRise,
  shadeColor,
  shadowOutline,
  wallLights,
  type ResolvedBlockDetail,
} from "./block-drawing.js";
import type { Point } from "./camera.js";
import type { ResolvedStyle } from "./style.js";
import { propFootprintCorners } from "./tilted-ground.js";

/** Triangles ready for a vertex buffer. */
export interface BlockMesh {
  /** Three numbers a vertex: map x, map y, height in world units. */
  positions: Float32Array;
  /** Four bytes a vertex: red, green, blue, alpha. */
  colors: Uint8Array;
  /** The number of vertices; three make a triangle. */
  vertexCount: number;
  /**
   * The shadows on the ground, when `detail.shadow` is on: three numbers a
   * vertex as in `positions`, every height 0. All in `shadowColor`; where
   * two overlap the ground is to be darkened once.
   */
  shadowPositions: Float32Array;
  shadowVertexCount: number;
  /** Red, green, blue, alpha as bytes. */
  shadowColor: readonly [number, number, number, number];
}

/** With facades, the foot of a wall has this share of the wall's colour; the colour grows to the full one at the top. */
export const WALL_FOOT_SHADE = 0.72;

/** With facades, a row of glass panes on each floor of this many world units (the 2D marks use the same). */
export const FACADE_FLOOR = 4;

/** With facades, a pane is this wide, with a gap of `PANE_GAP` to the next; a wall shorter than one pane and two margins gets none. */
export const PANE_WIDTH = 2.2;
export const PANE_GAP = 1.4;

/** With facades, the panes of a floor reach from this height above the floor to `PANE_HEAD`. */
export const PANE_SILL = 1.1;
export const PANE_HEAD = 3.1;

/** With facades, a pane stands this far out from its wall, so the card draws it in front of the wall. */
export const PANE_OUT = 0.08;

/** The colour of glass that a pane's colour is mixed from, with `GLASS_SHARE` of it and the rest the wall's colour. */
export const GLASS_COLOR: readonly [number, number, number] = [44, 58, 78];
export const GLASS_SHARE = 0.62;

/** With facades, a flat roof of a block at least a floor high has a rim this high round its edge... */
export const PARAPET_HEIGHT = 0.7;
/** ...and this wide, or a fifth of the shorter side when that is less. */
export const PARAPET_WIDTH = 0.6;

/** With facades, a flat roof of at least this area (square world units) on a block at least `ROOFTOP_MIN_HEIGHT` high carries small boxes. */
export const ROOFTOP_MIN_AREA = 60;
export const ROOFTOP_MIN_HEIGHT = 8;
/** A rooftop box is this high, and its side this share of the roof's shorter side. */
export const ROOFTOP_BOX_HEIGHT = 1.8;
export const ROOFTOP_BOX_SHARE = 0.24;
/** The grey a rooftop box's colour is mixed from, with half of it and half the roof's colour. */
export const ROOFTOP_GREY: readonly [number, number, number] = [205, 205, 200];

/**
 * With facades, a block at least `SETBACK_MIN_HEIGHT` high whose shorter side is at least
 * `SETBACK_MIN_SIDE` (not a house with a pitched roof) is narrower at the top: above
 * `SETBACK_SHARE` of its height, on a whole floor, it steps in by `SETBACK_INSET_SHARE` of the
 * shorter side (at least `SETBACK_INSET_MIN`).
 */
export const SETBACK_MIN_HEIGHT = 24;
export const SETBACK_MIN_SIDE = 10;
export const SETBACK_SHARE = 0.6;
export const SETBACK_INSET_SHARE = 0.16;
export const SETBACK_INSET_MIN = 1.2;

/** The kind of blocked area that stands up as a hill when `hills` is on. */
export const HILL_KIND = "mountain";

/** A standing hill is this share of the square root of its area high, and never higher than `HILL_MAX_HEIGHT`. */
export const HILL_HEIGHT_SHARE = 0.35;
export const HILL_MAX_HEIGHT = 160;
/** How far the rings of a hill wander in and out, and up and down, as shares: ridges and spurs instead of a dome. */
export const HILL_RUGGED = 0.14;
/** The rings of a hill from its foot up: share of the way out from the middle, share of its height. */
export const HILL_RINGS: readonly (readonly [number, number])[] = [
  [1, 0],
  [0.9, 0.16],
  [0.78, 0.34],
  [0.65, 0.52],
  [0.51, 0.68],
  [0.37, 0.82],
  [0.23, 0.93],
  [0.09, 1],
];
/** The colours of a hill's rings from the foot up, and of its top: grey-green, rock, pale rock, snow. */
export const HILL_COLORS: readonly (readonly [number, number, number])[] = [
  [168, 176, 142],
  [146, 168, 112],
  [158, 160, 120],
  [170, 162, 136],
  [182, 172, 148],
  [200, 192, 172],
  [226, 222, 210],
  [244, 242, 236],
  [250, 249, 245],
];

/** The kinds of prop that stand up as trees when `trees` is on. */
export const TREE_KINDS: readonly string[] = ["tree", "bush"];
/** A standing tree is this many times its width high (a bush half of that). */
export const TREE_HEIGHT_SHARE = 1.35;
/** The crown starts this share of the height above the ground; the trunk is this share of the width thick. */
export const CROWN_START_SHARE = 0.28;
export const TRUNK_SHARE = 0.14;
/** The greens a tree without a hex colour of its own is drawn in, chosen by its id. */
export const TREE_GREENS: readonly (readonly [number, number, number])[] = [
  [86, 138, 74],
  [70, 120, 66],
  [104, 148, 80],
  [78, 128, 88],
];
export const TRUNK_COLOR: readonly [number, number, number] = [112, 88, 66];
/** The sides of a crown's rings; few, so a wood of hundreds costs little. */
const CROWN_SIDES = 7;

/** The colour used when a colour is not written as `#rgb`, `#rrggbb` or `#rrggbbaa`. */
export const MESH_FALLBACK_COLOR: readonly [number, number, number, number] = [184, 176, 156, 255];

const parsed = new Map<string, readonly [number, number, number, number] | null>();

/** A colour written as `#rgb`, `#rrggbb` or `#rrggbbaa` as four bytes, or undefined for any other text. */
export function hexColorBytes(color: string): readonly [number, number, number, number] | undefined {
  const known = parsed.get(color);
  if (known !== undefined) return known ?? undefined;
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i.exec(color)?.[1];
  let bytes: readonly [number, number, number, number] | null = null;
  if (hex !== undefined) {
    const full = hex.length === 3 ? hex.replace(/./g, (c) => c + c) : hex;
    const part = (at: number): number => parseInt(full.slice(at, at + 2), 16);
    bytes = [part(0), part(2), part(4), full.length === 8 ? part(6) : 255];
  }
  if (parsed.size < 4096) parsed.set(color, bytes);
  return bytes ?? undefined;
}

/** The shorter side of a four-cornered footprint. */
function shorterSide(cs: readonly Point[]): number {
  const side = (i: number): number => Math.hypot(cs[(i + 1) % 4]!.x - cs[i]!.x, cs[(i + 1) % 4]!.y - cs[i]!.y);
  return Math.min(side(0), side(1));
}

/**
 * How high a shaped building stands: its base, every usable tier and half of
 * a spire (a spire is thin, so its shadow is short). A building without a
 * shape is its base.
 */
export function shapedHeight(shape: BuildingShape | undefined, base: number): number {
  if (shape === undefined || !(base > 0)) return base;
  let height = base;
  for (const tier of shape.tiers ?? []) {
    if (!(tier.height > 0) || !(tier.inset >= 0)) break;
    height += tier.height;
  }
  if (shape.roof === "spire" && typeof shape.spireHeight === "number" && shape.spireHeight > 0) height += shape.spireHeight / 2;
  return height;
}

/** The four corners of a rectangle each moved in by `width` along both of its sides. */
function insetRectangle(corners: readonly Point[], width: number): Point[] {
  const unit = (from: Point, to: Point): Point => {
    const l = Math.hypot(to.x - from.x, to.y - from.y);
    return { x: (to.x - from.x) / l, y: (to.y - from.y) / l };
  };
  return corners.map((c, i) => {
    const next = unit(c, corners[(i + 1) % 4]!);
    const back = unit(c, corners[(i + 3) % 4]!);
    return { x: c.x + (next.x + back.x) * width, y: c.y + (next.y + back.y) * width };
  });
}

/** Where a tall block steps in, and the corners of its narrower top; undefined for a block that keeps its footprint. */
export function setbackOf(corners: readonly Point[], height: number): { at: number; corners: Point[] } | undefined {
  if (corners.length !== 4 || !(height >= SETBACK_MIN_HEIGHT)) return undefined;
  const side = (i: number): number => Math.hypot(corners[(i + 1) % 4]!.x - corners[i]!.x, corners[(i + 1) % 4]!.y - corners[i]!.y);
  const shorter = Math.min(side(0), side(1));
  if (!(shorter >= SETBACK_MIN_SIDE)) return undefined;
  const at = Math.max(2 * FACADE_FLOOR, Math.floor((height * SETBACK_SHARE) / FACADE_FLOOR) * FACADE_FLOOR);
  if (at >= height - FACADE_FLOOR) return undefined;
  return { at, corners: insetRectangle(corners, Math.max(SETBACK_INSET_MIN, shorter * SETBACK_INSET_SHARE)) };
}

/**
 * A hill standing on an outline: rings drawn in towards the outline's middle
 * as they rise (a rounded profile), closed at the top. Each ring has a colour
 * from the foot to the top, and each face is lit by how much it faces the sun.
 * An outline of fewer than three usable corners, or of no area, is left out.
 */
function standingHill(
  outline: readonly Point[],
  vertex: (p: Point, h: number, c: readonly [number, number, number, number]) => void,
): void {
  const corners = outline.filter((p) => Number.isFinite(p.x) && Number.isFinite(p.y));
  if (corners.length < 3) return;
  let area = 0;
  let cx = 0;
  let cy = 0;
  for (let i = 0; i < corners.length; i++) {
    const p = corners[i]!;
    const q = corners[(i + 1) % corners.length]!;
    area += p.x * q.y - q.x * p.y;
    cx += p.x;
    cy += p.y;
  }
  area = Math.abs(area) / 2;
  if (!(area > 0)) return;
  const middle = { x: cx / corners.length, y: cy / corners.length };
  const top = Math.min(HILL_MAX_HEIGHT, HILL_HEIGHT_SHARE * Math.sqrt(area));
  // Wobbles round the hill, the same on every ring, so they run up it as ridges; the phases
  // come from where the hill stands, so a map looks the same every time.
  const seed = Math.abs(Math.sin(middle.x * 12.9898 + middle.y * 78.233)) * 43758.5453;
  const phase = (k: number): number => ((seed * (k + 1)) % 1) * 2 * Math.PI;
  const wobble = (angle: number): number =>
    0.55 * Math.sin(3 * angle + phase(0)) + 0.3 * Math.sin(7 * angle + phase(1)) + 0.15 * Math.sin(13 * angle + phase(2));
  const rings = HILL_RINGS.map(([share, rise], k) => {
    // The foot keeps the outline; the wobble grows towards the middle of the slope.
    const amount = k === 0 ? 0 : HILL_RUGGED * Math.sin(Math.PI * rise);
    return {
      points: corners.map((p) => {
        const w = wobble(Math.atan2(p.y - middle.y, p.x - middle.x));
        const s = share * (1 + amount * w);
        return { x: middle.x + (p.x - middle.x) * s, y: middle.y + (p.y - middle.y) * s };
      }),
      heights: corners.map((p) => top * rise * (1 + amount * 0.8 * wobble(Math.atan2(p.y - middle.y, p.x - middle.x) + 0.6))),
    };
  });
  // The light on a face: its normal against a sun in the north-west, high up.
  const sun = { x: SUN_DIRECTION.x * 0.6, y: SUN_DIRECTION.y * 0.6, z: 0.8 };
  const lit = (a: Point, ah: number, b: Point, bh: number, c: Point, ch: number): number => {
    const ux = b.x - a.x;
    const uy = b.y - a.y;
    const uz = bh - ah;
    const vx = c.x - a.x;
    const vy = c.y - a.y;
    const vz = ch - ah;
    let nx = uy * vz - uz * vy;
    let ny = uz * vx - ux * vz;
    let nz = ux * vy - uy * vx;
    if (nz < 0) {
      nx = -nx;
      ny = -ny;
      nz = -nz;
    }
    const l = Math.hypot(nx, ny, nz) || 1;
    const facing = (nx * sun.x + ny * sun.y + nz * sun.z) / l;
    return 0.7 + 0.42 * Math.max(0, facing);
  };
  const colourAt = (k: number): readonly [number, number, number, number] => {
    const c = HILL_COLORS[Math.min(k, HILL_COLORS.length - 1)]!;
    return [c[0], c[1], c[2], 255];
  };
  const tri = (a: Point, ah: number, ac: number, b: Point, bh: number, bc: number, c: Point, ch: number, cc: number): void => {
    const light = lit(a, ah, b, bh, c, ch);
    vertex(a, ah, scaled(colourAt(ac), light));
    vertex(b, bh, scaled(colourAt(bc), light));
    vertex(c, ch, scaled(colourAt(cc), light));
  };
  const n = corners.length;
  for (let k = 0; k + 1 < rings.length; k++) {
    const lo = rings[k]!;
    const hi = rings[k + 1]!;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      tri(lo.points[i]!, lo.heights[i]!, k, lo.points[j]!, lo.heights[j]!, k, hi.points[j]!, hi.heights[j]!, k + 1);
      tri(lo.points[i]!, lo.heights[i]!, k, hi.points[j]!, hi.heights[j]!, k + 1, hi.points[i]!, hi.heights[i]!, k + 1);
    }
  }
  const last = rings[rings.length - 1]!;
  const k = rings.length - 1;
  for (let i = 0; i < n; i++) {
    tri(last.points[i]!, last.heights[i]!, k, last.points[(i + 1) % n]!, last.heights[(i + 1) % n]!, k, middle, top, k + 1);
  }
}

/** A small hash of a text, the same every time. */
function hashOf(text: string): number {
  let hash = 2166136261;
  for (let k = 0; k < text.length; k++) hash = Math.imul(hash ^ text.charCodeAt(k), 16777619) >>> 0;
  return hash;
}

/**
 * A tree standing on its prop's middle: a four-sided trunk, then a crown of
 * rings (wide low down, narrower up, to a point), each face lit by how much
 * it faces the sun and the upper ones lighter. Returns its height; a prop
 * with a size that is not finite and above 0 is left out (height 0).
 */
function standingTree(
  prop: PropData,
  vertex: (p: Point, h: number, c: readonly [number, number, number, number]) => void,
): number {
  const size = Math.min(prop.width, prop.height);
  if (!TREE_KINDS.includes(prop.kind) || !(size > 0) || !Number.isFinite(size)) return 0;
  if (!Number.isFinite(prop.x) || !Number.isFinite(prop.y)) return 0;
  const hash = hashOf(prop.id);
  const own = prop.color === undefined ? undefined : hexColorBytes(prop.color);
  const pick = TREE_GREENS[hash % TREE_GREENS.length]!;
  const green: readonly [number, number, number, number] = own ?? [pick[0], pick[1], pick[2], 255];
  const bush = prop.kind === "bush";
  const total = size * TREE_HEIGHT_SHARE * (bush ? 0.5 : 1) * (0.9 + (((hash >>> 8) & 255) / 255) * 0.2);
  const crownLow = total * (bush ? 0.05 : CROWN_START_SHARE);
  const radius = size / 2;
  const at = (r: number, a: number): Point => ({ x: prop.x + r * Math.cos(a), y: prop.y + r * Math.sin(a) });
  if (!bush) {
    const t = (size * TRUNK_SHARE) / 2;
    const trunk = [0, 1, 2, 3].map((i) => at(t, 0.4 + (i * Math.PI) / 2));
    const top = crownLow + 0.5;
    for (let i = 0; i < 4; i++) {
      const a = trunk[i]!;
      const b = trunk[(i + 1) % 4]!;
      const c = scaled([TRUNK_COLOR[0], TRUNK_COLOR[1], TRUNK_COLOR[2], 255], 0.85 + 0.15 * (i % 2));
      vertex(a, 0, c);
      vertex(b, 0, c);
      vertex(b, top, c);
      vertex(a, 0, c);
      vertex(b, top, c);
      vertex(a, top, c);
    }
  }
  // Rings from the bottom of the crown up: share of the radius, share of the crown's height.
  const rings: readonly (readonly [number, number])[] = [
    [0.55, 0],
    [1, 0.32],
    [0.85, 0.62],
    [0.45, 0.88],
  ];
  const crown = total - crownLow;
  const turn = ((hash >>> 16) & 255) / 255;
  const made = rings.map(([r, h]) => ({
    points: Array.from({ length: CROWN_SIDES }, (_, i) => at(radius * r, ((i + turn) / CROWN_SIDES) * 2 * Math.PI)),
    h: crownLow + crown * h,
  }));
  const triangle = (a: Point, ah: number, b: Point, bh: number, c: Point, ch: number): void => {
    const mx = (a.x + b.x + c.x) / 3 - prop.x;
    const my = (a.y + b.y + c.y) / 3 - prop.y;
    const l = Math.hypot(mx, my) || 1;
    const up = ((ah + bh + ch) / 3 - crownLow) / (crown || 1);
    const facing = (mx / l) * SUN_DIRECTION.x + (my / l) * SUN_DIRECTION.y;
    const color = scaled(green, 0.78 + 0.2 * facing + 0.18 * up);
    vertex(a, ah, color);
    vertex(b, bh, color);
    vertex(c, ch, color);
  };
  const centre = { x: prop.x, y: prop.y };
  // The underside, then the bands between the rings, then the top to a point.
  const first = made[0]!;
  for (let i = 0; i < CROWN_SIDES; i++) {
    triangle(centre, crownLow, first.points[i]!, first.h, first.points[(i + 1) % CROWN_SIDES]!, first.h);
  }
  for (let k = 0; k + 1 < made.length; k++) {
    const lo = made[k]!;
    const hi = made[k + 1]!;
    for (let i = 0; i < CROWN_SIDES; i++) {
      const j = (i + 1) % CROWN_SIDES;
      triangle(lo.points[i]!, lo.h, lo.points[j]!, lo.h, hi.points[j]!, hi.h);
      triangle(lo.points[i]!, lo.h, hi.points[j]!, hi.h, hi.points[i]!, hi.h);
    }
  }
  const last = made[made.length - 1]!;
  for (let i = 0; i < CROWN_SIDES; i++) {
    triangle(last.points[i]!, last.h, last.points[(i + 1) % CROWN_SIDES]!, last.h, centre, total);
  }
  return total;
}

/**
 * The shadow of a standing tree: its crown's round outline on the ground,
 * moved towards `SHADOW_DIRECTION` as the shadows of the blocks are, by
 * `SHADOW_LENGTH_FRACTION` of the height of the crown's middle.
 */
function treeShadow(prop: PropData, total: number, shadows: number[]): void {
  const radius = Math.min(prop.width, prop.height) / 2;
  const reach = SHADOW_LENGTH_FRACTION * total * 0.6;
  const cx = prop.x + SHADOW_DIRECTION.x * reach;
  const cy = prop.y + SHADOW_DIRECTION.y * reach;
  for (let i = 0; i < CROWN_SIDES; i++) {
    const a = (i / CROWN_SIDES) * 2 * Math.PI;
    const b = ((i + 1) / CROWN_SIDES) * 2 * Math.PI;
    shadows.push(cx, cy, 0, cx + radius * Math.cos(a), cy + radius * Math.sin(a), 0, cx + radius * Math.cos(b), cy + radius * Math.sin(b), 0);
  }
}

/** A colour with its red, green and blue times `share`, at most 255 each; alpha kept. */
function scaled(c: readonly [number, number, number, number], share: number): readonly [number, number, number, number] {
  const part = (v: number): number => Math.min(255, Math.round(v * share));
  return [part(c[0]), part(c[1]), part(c[2]), c[3]];
}

/**
 * Builds the triangles of the blocks. A block of no height is its roof on
 * the ground. `detail.windows`, `roofRim` and `outline` are not part of the
 * mesh: a graphics card draws plain faces.
 */
export function buildBlockMesh(
  blocks: readonly { prop: PropData; height: number }[],
  style: ResolvedStyle,
  detail: ResolvedBlockDetail,
  extras: { trees?: readonly PropData[]; hills?: readonly (readonly Point[])[] } = {},
): BlockMesh {
  const positions: number[] = [];
  const colors: number[] = [];
  const shadows: number[] = [];
  const vertex = (p: Point, h: number, c: readonly [number, number, number, number]): void => {
    positions.push(p.x, p.y, h);
    colors.push(c[0], c[1], c[2], c[3]);
  };
  const bytesOf = (color: string, fallback: string): readonly [number, number, number, number] =>
    hexColorBytes(color) ?? hexColorBytes(fallback) ?? MESH_FALLBACK_COLOR;
  /** A wall from `a` to `b` up to `top`, its colour `foot` at the ground and `head` at the top. */
  const wall = (a: Point, b: Point, bottom: number, top: number, foot: readonly [number, number, number, number], head: readonly [number, number, number, number]): void => {
    vertex(a, bottom, foot);
    vertex(b, bottom, foot);
    vertex(b, top, head);
    vertex(a, bottom, foot);
    vertex(b, top, head);
    vertex(a, top, head);
  };
  /**
   * The glass panes of a wall from `a` to `b` that stands from `bottom` to `top`: one
   * row on each whole floor (floors counted from the ground), panes spread evenly
   * along the wall, a little out from it.
   */
  const panesOn = (
    a: Point,
    b: Point,
    bottom: number,
    top: number,
    wallColor: readonly [number, number, number, number],
    outward: number,
  ): void => {
    const length = Math.hypot(b.x - a.x, b.y - a.y);
    const count = Math.floor((length - PANE_GAP) / (PANE_WIDTH + PANE_GAP));
    if (count < 1) return;
    const ux = (b.x - a.x) / length;
    const uy = (b.y - a.y) / length;
    // Out of the footprint: the wall's direction turned a quarter, on the side `outward` says.
    const ox = outward * uy * PANE_OUT;
    const oy = -outward * ux * PANE_OUT;
    const margin = (length - count * PANE_WIDTH - (count - 1) * PANE_GAP) / 2;
    const glass = (share: number): readonly [number, number, number, number] => [
      Math.round((GLASS_COLOR[0] * GLASS_SHARE + wallColor[0] * (1 - GLASS_SHARE)) * share),
      Math.round((GLASS_COLOR[1] * GLASS_SHARE + wallColor[1] * (1 - GLASS_SHARE)) * share),
      Math.round((GLASS_COLOR[2] * GLASS_SHARE + wallColor[2] * (1 - GLASS_SHARE)) * share),
      wallColor[3],
    ];
    const low = glass(1);
    const high = glass(1.25);
    for (let f = Math.ceil(bottom / FACADE_FLOOR - 1e-9); ; f++) {
      const sill = f * FACADE_FLOOR + PANE_SILL;
      const head = f * FACADE_FLOOR + PANE_HEAD;
      if (head > top - 0.4) break;
      for (let k = 0; k < count; k++) {
        const from = margin + k * (PANE_WIDTH + PANE_GAP);
        const to = from + PANE_WIDTH;
        const p = { x: a.x + ux * from + ox, y: a.y + uy * from + oy };
        const q = { x: a.x + ux * to + ox, y: a.y + uy * to + oy };
        wall(p, q, sill, head, low, high);
      }
    }
  };
  /**
   * The rim round a flat roof (outer face in the wall colour, inner face and
   * top in shades of the roof) and, on a large roof of a tall block, one or
   * two small boxes. The footprint is a rectangle of four corners.
   */
  const roofDetail = (
    prop: PropData,
    corners: readonly Point[],
    height: number,
    roof: readonly [number, number, number, number],
    wallBytes: (i: number) => readonly [number, number, number, number],
    boxes: boolean,
  ): void => {
    const side = (i: number): number => Math.hypot(corners[(i + 1) % 4]!.x - corners[i]!.x, corners[(i + 1) % 4]!.y - corners[i]!.y);
    const shorter = Math.min(side(0), side(1));
    const longer = Math.max(side(0), side(1));
    if (!(shorter > 0)) return;
    const width = Math.min(PARAPET_WIDTH, shorter / 5);
    const unit = (from: Point, to: Point): Point => {
      const l = Math.hypot(to.x - from.x, to.y - from.y);
      return { x: (to.x - from.x) / l, y: (to.y - from.y) / l };
    };
    const inner = insetRectangle(corners, width);
    const top = height + PARAPET_HEIGHT;
    const rimTop = scaled(roof, 1.12);
    const rimIn = scaled(roof, 0.78);
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      const outer = wallBytes(i);
      wall(corners[i]!, corners[j]!, height, top, outer, outer);
      wall(inner[j]!, inner[i]!, height, top, rimIn, rimIn);
      face(
        [
          [corners[i]!, top],
          [corners[j]!, top],
          [inner[j]!, top],
          [inner[i]!, top],
        ],
        rimTop,
      );
    }
    if (!boxes || height < ROOFTOP_MIN_HEIGHT || shorter * longer < ROOFTOP_MIN_AREA) return;
    const grey: readonly [number, number, number, number] = [
      Math.round((ROOFTOP_GREY[0] + roof[0]) / 2),
      Math.round((ROOFTOP_GREY[1] + roof[1]) / 2),
      Math.round((ROOFTOP_GREY[2] + roof[2]) / 2),
      roof[3],
    ];
    // Where the boxes stand comes from the block's id, so a town looks the same every time.
    let hash = 2166136261;
    for (let k = 0; k < prop.id.length; k++) hash = Math.imul(hash ^ prop.id.charCodeAt(k), 16777619) >>> 0;
    const along = unit(corners[0]!, corners[1]!);
    const across = unit(corners[0]!, corners[3]!);
    const lengthAlong = side(0);
    const lengthAcross = side(3);
    const half = (shorter * ROOFTOP_BOX_SHARE) / 2;
    const count = shorter * longer >= 3 * ROOFTOP_MIN_AREA ? 2 : 1;
    for (let n = 0; n < count; n++) {
      const u = ((hash >>> (n * 8)) & 255) / 255;
      const v = ((hash >>> (n * 8 + 4)) & 255) / 255;
      // Kept clear of the rim.
      const spare = (l: number): number => Math.max(0, l - 2 * (width + half));
      const a = width + half + u * spare(lengthAlong);
      const b = width + half + v * spare(lengthAcross);
      const centre = { x: corners[0]!.x + along.x * a + across.x * b, y: corners[0]!.y + along.y * a + across.y * b };
      const box = [
        { x: centre.x - along.x * half - across.x * half, y: centre.y - along.y * half - across.y * half },
        { x: centre.x + along.x * half - across.x * half, y: centre.y + along.y * half - across.y * half },
        { x: centre.x + along.x * half + across.x * half, y: centre.y + along.y * half + across.y * half },
        { x: centre.x - along.x * half + across.x * half, y: centre.y - along.y * half + across.y * half },
      ];
      const boxTop = height + ROOFTOP_BOX_HEIGHT;
      for (let i = 0; i < 4; i++) {
        const shade = scaled(grey, i % 2 === 0 ? 0.86 : 0.74);
        wall(box[i]!, box[(i + 1) % 4]!, height, boxTop, shade, shade);
      }
      face(box.map((c): readonly [Point, number] => [c, boxTop]), grey);
    }
  };
  /** A flat face of three or more corners, as a fan of triangles from its first corner. */
  const face = (corners: readonly (readonly [Point, number])[], c: readonly [number, number, number, number]): void => {
    for (let i = 1; i + 1 < corners.length; i++) {
      vertex(corners[0]![0], corners[0]![1], c);
      vertex(corners[i]![0], corners[i]![1], c);
      vertex(corners[i + 1]![0], corners[i + 1]![1], c);
    }
  };

  for (const block of blocks) {
    const corners = propFootprintCorners(block.prop);
    if (corners.length < 3 || corners.some((c) => !Number.isFinite(c.x) || !Number.isFinite(c.y))) continue;
    const height = Number.isFinite(block.height) && block.height > 0 ? block.height : 0;
    if (detail.shadow && height > 0) {
      const outline = shadowOutline(block.prop, shapedHeight(block.prop.shape, height));
      for (let i = 1; i + 1 < outline.length; i++) {
        shadows.push(outline[0]!.x, outline[0]!.y, 0, outline[i]!.x, outline[i]!.y, 0, outline[i + 1]!.x, outline[i + 1]!.y, 0);
      }
    }
    const sideColor = block.prop.sideColor ?? style.raisedBlockSideColor;
    const roofColor = block.prop.color ?? style.raisedBlockTopColor;
    const lit = detail.shading === true ? wallLights(corners) : undefined;
    const wallBytes = (i: number): readonly [number, number, number, number] =>
      bytesOf(lit === undefined ? sideColor : shadeColor(sideColor, lit[i]!), style.raisedBlockSideColor);
    // Which way is out of the footprint: +1 when its corners run anticlockwise in map coordinates.
    let area = 0;
    for (let i = 0; i < corners.length; i++) {
      const p = corners[i]!;
      const q = corners[(i + 1) % corners.length]!;
      area += p.x * q.y - q.x * p.y;
    }
    const outward = area >= 0 ? 1 : -1;
    /** A gabled roof on four corners at `base`: the ridge along the longer side, two slopes, two gables. */
    const gabledRoof = (cs: readonly Point[], base: number, rise: number): void => {
      const length = (i: number): number => Math.hypot(cs[(i + 1) % 4]!.x - cs[i]!.x, cs[(i + 1) % 4]!.y - cs[i]!.y);
      const first = length(0) >= length(1) ? 0 : 1;
      const at = (i: number): number => (first + i) % 4;
      const middle = (i: number, j: number): Point => ({ x: (cs[i]!.x + cs[j]!.x) / 2, y: (cs[i]!.y + cs[j]!.y) / 2 });
      const ridge = [middle(at(1), at(2)), middle(at(3), at(0))];
      const top = base + rise;
      const lights = lit ?? wallLights(cs);
      const slope = (i: number): readonly [number, number, number, number] =>
        bytesOf(shadeColor(roofColor, lights[at(i)]!), style.raisedBlockTopColor);
      const gable = (i: number): readonly [number, number, number, number] =>
        bytesOf(lit === undefined ? sideColor : shadeColor(sideColor, lights[at(i)]!), style.raisedBlockSideColor);
      face([[cs[at(0)]!, base], [cs[at(1)]!, base], [ridge[0]!, top], [ridge[1]!, top]], slope(0));
      face([[cs[at(2)]!, base], [cs[at(3)]!, base], [ridge[1]!, top], [ridge[0]!, top]], slope(2));
      face([[cs[at(1)]!, base], [cs[at(2)]!, base], [ridge[0]!, top]], gable(1));
      face([[cs[at(3)]!, base], [cs[at(0)]!, base], [ridge[1]!, top]], gable(3));
    };
    /** A spire on four corners at `base`: four faces up to a point over the middle, lit like walls. */
    const spireRoof = (cs: readonly Point[], base: number, rise: number): void => {
      const apex = { x: (cs[0]!.x + cs[1]!.x + cs[2]!.x + cs[3]!.x) / 4, y: (cs[0]!.y + cs[1]!.y + cs[2]!.y + cs[3]!.y) / 4 };
      const lights = lit ?? wallLights(cs);
      for (let i = 0; i < 4; i++) {
        face([[cs[i]!, base], [cs[(i + 1) % 4]!, base], [apex, base + rise]], bytesOf(shadeColor(roofColor, lights[i]!), style.raisedBlockTopColor));
      }
    };
    const shape = block.prop.shape;
    if (shape !== undefined && height > 0 && corners.length === 4) {
      // The parts of a shaped building: the base on the footprint, then each tier moved in
      // from the part below. A tier that would leave no footprint ends the stack.
      const parts: { corners: Point[]; bottom: number; top: number }[] = [{ corners: [...corners], bottom: 0, top: height }];
      for (const tier of shape.tiers ?? []) {
        const below = parts[parts.length - 1]!;
        if (!(tier.height > 0) || !(tier.inset >= 0) || !(tier.inset * 2 < shorterSide(below.corners) - 1)) break;
        parts.push({
          corners: tier.inset > 0 ? insetRectangle(below.corners, tier.inset) : below.corners,
          bottom: below.top,
          top: below.top + tier.height,
        });
      }
      const roofBytes = bytesOf(roofColor, style.raisedBlockTopColor);
      parts.forEach((part, k) => {
        const last = k === parts.length - 1;
        for (let i = 0; i < 4; i++) {
          const a = part.corners[i]!;
          const b = part.corners[(i + 1) % 4]!;
          const head = wallBytes(i);
          wall(a, b, part.bottom, part.top, detail.facades === true ? scaled(head, k === 0 ? WALL_FOOT_SHADE : 0.9) : head, head);
          if (detail.facades === true) panesOn(a, b, part.bottom, part.top, head, outward);
        }
        if (last && shape.roof === "spire") {
          spireRoof(part.corners, part.top, shape.spireHeight ?? shorterSide(part.corners));
          return;
        }
        if (last && shape.roof === "pitched") {
          gabledRoof(part.corners, part.top, roofRise(part.corners));
          return;
        }
        face(part.corners.map((c): readonly [Point, number] => [c, part.top]), roofBytes);
        if (detail.facades === true) roofDetail(block.prop, part.corners, part.top, roofBytes, wallBytes, last);
      });
      continue;
    }
    const setback = detail.facades === true && !(detail.roofs === true && block.prop.kind === PITCHED_ROOF_KIND)
      ? setbackOf(corners, height)
      : undefined;
    // With a setback the walls of the footprint stop where the narrower top begins.
    const bodyTop = setback?.at ?? height;
    if (height > 0) {
      for (let i = 0; i < corners.length; i++) {
        const a = corners[i]!;
        const b = corners[(i + 1) % corners.length]!;
        if (detail.facades === true) {
          const head = wallBytes(i);
          wall(a, b, 0, bodyTop, scaled(head, WALL_FOOT_SHADE), head);
          panesOn(a, b, 0, bodyTop, head, outward);
          continue;
        }
        face(
          [
            [a, 0],
            [b, 0],
            [b, height],
            [a, height],
          ],
          wallBytes(i),
        );
      }
    }
    const rise = detail.roofs === true && height > 0 && block.prop.kind === PITCHED_ROOF_KIND ? roofRise(corners) : 0;
    if (rise > 0 && corners.length === 4) {
      gabledRoof(corners, height, rise);
      continue;
    }
    const roofBytes = bytesOf(roofColor, style.raisedBlockTopColor);
    if (setback !== undefined) {
      // The lower roof round the narrower top, with its rim, then the top itself.
      face(
        corners.map((c): readonly [Point, number] => [c, bodyTop]),
        roofBytes,
      );
      roofDetail(block.prop, corners, bodyTop, roofBytes, wallBytes, false);
      const upper = setback.corners;
      for (let i = 0; i < 4; i++) {
        const head = wallBytes(i);
        wall(upper[i]!, upper[(i + 1) % 4]!, bodyTop, height, scaled(head, 0.9), head);
        panesOn(upper[i]!, upper[(i + 1) % 4]!, bodyTop, height, head, outward);
      }
      face(
        upper.map((c): readonly [Point, number] => [c, height]),
        roofBytes,
      );
      roofDetail(block.prop, upper, height, roofBytes, wallBytes, true);
      continue;
    }
    face(
      corners.map((c): readonly [Point, number] => [c, height]),
      roofBytes,
    );
    if (detail.facades === true && height >= FACADE_FLOOR && corners.length === 4) {
      roofDetail(block.prop, corners, height, roofBytes, wallBytes, true);
    }
  }
  if (detail.hills === true) {
    for (const hill of extras.hills ?? []) standingHill(hill, vertex);
  }
  if (detail.trees === true) {
    for (const tree of extras.trees ?? []) {
      const total = standingTree(tree, vertex);
      if (detail.shadow && total > 0) treeShadow(tree, total, shadows);
    }
  }
  return {
    positions: new Float32Array(positions),
    colors: new Uint8Array(colors),
    vertexCount: positions.length / 3,
    shadowPositions: new Float32Array(shadows),
    shadowVertexCount: shadows.length / 3,
    shadowColor: hexColorBytes(style.raisedBlockShadowColor) ?? [0, 0, 0, 64],
  };
}
