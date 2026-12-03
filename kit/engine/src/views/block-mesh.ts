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
    if (height > 0) {
      for (let i = 0; i < corners.length; i++) {
        const a = corners[i]!;
        const b = corners[(i + 1) % corners.length]!;
        if (detail.facades === true) {
          const head = wallBytes(i);
          wall(a, b, 0, height, scaled(head, WALL_FOOT_SHADE), head);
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
