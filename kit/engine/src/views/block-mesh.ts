// The raised blocks of a map as triangles for a graphics card: every wall
// and roof as flat-coloured triangles in map coordinates with a height. Pure
// code: it reads props and colours and returns arrays. The colours are the
// ones `drawRaisedBlocks` fills with (the block's own or the style's, a wall
// lit by the sun when `shading` is on, a gabled roof on a house when `roofs`
// is on), so the two ways of drawing show the same town.

import type { PropData } from "../types.js";
import {
  PITCHED_ROOF_KIND,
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

/** A colour with its red, green and blue times `share`; alpha kept. */
function scaled(c: readonly [number, number, number, number], share: number): readonly [number, number, number, number] {
  return [Math.round(c[0] * share), Math.round(c[1] * share), Math.round(c[2] * share), c[3]];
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
   * The glass panes of a wall from `a` to `b` of a block `height` high: one row a
   * whole floor, panes spread evenly along the wall, a little out from it.
   */
  const panesOn = (a: Point, b: Point, height: number, wallColor: readonly [number, number, number, number], outward: number): void => {
    const length = Math.hypot(b.x - a.x, b.y - a.y);
    const count = Math.floor((length - PANE_GAP) / (PANE_WIDTH + PANE_GAP));
    const floors = Math.floor(height / FACADE_FLOOR);
    if (count < 1 || floors < 1) return;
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
    for (let f = 0; f < floors; f++) {
      const sill = f * FACADE_FLOOR + PANE_SILL;
      const head = f * FACADE_FLOOR + PANE_HEAD;
      if (head > height - 0.4) break;
      for (let k = 0; k < count; k++) {
        const from = margin + k * (PANE_WIDTH + PANE_GAP);
        const to = from + PANE_WIDTH;
        const p = { x: a.x + ux * from + ox, y: a.y + uy * from + oy };
        const q = { x: a.x + ux * to + ox, y: a.y + uy * to + oy };
        wall(p, q, sill, head, low, high);
      }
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
      const outline = shadowOutline(block.prop, height);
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
    if (height > 0) {
      for (let i = 0; i < corners.length; i++) {
        const a = corners[i]!;
        const b = corners[(i + 1) % corners.length]!;
        if (detail.facades === true) {
          const head = wallBytes(i);
          wall(a, b, 0, height, scaled(head, WALL_FOOT_SHADE), head);
          panesOn(a, b, height, head, outward);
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
      // The same roof as drawGabledRoof: the ridge along the longer side, two slopes, two gables.
      const length = (i: number): number =>
        Math.hypot(corners[(i + 1) % 4]!.x - corners[i]!.x, corners[(i + 1) % 4]!.y - corners[i]!.y);
      const first = length(0) >= length(1) ? 0 : 1;
      const at = (i: number): number => (first + i) % 4;
      const middle = (i: number, j: number): Point => ({
        x: (corners[i]!.x + corners[j]!.x) / 2,
        y: (corners[i]!.y + corners[j]!.y) / 2,
      });
      const ridge = [middle(at(1), at(2)), middle(at(3), at(0))];
      const top = height + rise;
      const lights = lit ?? wallLights(corners);
      const slope = (i: number): readonly [number, number, number, number] =>
        bytesOf(shadeColor(roofColor, lights[at(i)]!), style.raisedBlockTopColor);
      const gable = (i: number): readonly [number, number, number, number] =>
        bytesOf(lit === undefined ? sideColor : shadeColor(sideColor, lights[at(i)]!), style.raisedBlockSideColor);
      face(
        [
          [corners[at(0)]!, height],
          [corners[at(1)]!, height],
          [ridge[0]!, top],
          [ridge[1]!, top],
        ],
        slope(0),
      );
      face(
        [
          [corners[at(2)]!, height],
          [corners[at(3)]!, height],
          [ridge[1]!, top],
          [ridge[0]!, top],
        ],
        slope(2),
      );
      face(
        [
          [corners[at(1)]!, height],
          [corners[at(2)]!, height],
          [ridge[0]!, top],
        ],
        gable(1),
      );
      face(
        [
          [corners[at(3)]!, height],
          [corners[at(0)]!, height],
          [ridge[1]!, top],
        ],
        gable(3),
      );
      continue;
    }
    face(
      corners.map((c): readonly [Point, number] => [c, height]),
      bytesOf(roofColor, style.raisedBlockTopColor),
    );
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
