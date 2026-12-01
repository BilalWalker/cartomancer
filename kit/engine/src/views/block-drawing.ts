// Block_Drawing: the one shared drawing code for raised blocks (buildings and
// similar props) under the Perspective_Projection. Blocks are drawn farther
// before nearer; each shows the side faces whose outward normal looks towards
// the eye (back faces are culled), the farther face first, then the top face.
// The detail options (windows, roof rim, shadow) are all off by default and
// draw nothing yet. No browser code.

import type { PropData } from "../types.js";
import type { Camera, Point } from "./camera.js";
import type { CanvasInterface } from "./canvas-interface.js";
import type { ResolvedStyle } from "./style.js";
import {
  footprintUnderNearClip,
  nearClipPropNotice,
  propFootprintCorners,
  type TiltedGroundView,
} from "./tilted-ground.js";
import { depthOf, eyeGroundPoint, projectTilted, sortByDepth } from "./tilted-projection.js";
import { isViewError, notice, type Notice } from "./view-errors.js";

/** The three detail options of the raised-block look, each a boolean, default false. */
export interface BlockDetailOptions {
  /** Rows of small marks on the side faces. */
  windows?: boolean;
  /** A rim inset from the edge of the roof. */
  roofRim?: boolean;
  /** A shadow on the ground behind each block. */
  shadow?: boolean;
}

/** The detail options with every field present; what `drawRaisedBlocks` takes. */
export interface ResolvedBlockDetail {
  windows: boolean;
  roofRim: boolean;
  shadow: boolean;
}

export const DEFAULT_BLOCK_DETAIL: ResolvedBlockDetail = { windows: false, roofRim: false, shadow: false };

/** Fills in absent fields with false. */
export function resolveBlockDetail(options: BlockDetailOptions | undefined): ResolvedBlockDetail {
  return {
    windows: options?.windows === true,
    roofRim: options?.roofRim === true,
    shadow: options?.shadow === true,
  };
}

/** A canonical string of the detail options for a cache key, for example "w1r0s1". */
export function blockDetailKey(detail: ResolvedBlockDetail): string {
  return `w${detail.windows ? 1 : 0}r${detail.roofRim ? 1 : 0}s${detail.shadow ? 1 : 0}`;
}

/** One block ready to draw: the prop it came from, its ground point and its height. */
export interface RaisedBlock {
  id: string;
  ground: Point;
  prop: PropData;
  height: number;
}

/**
 * Draws the raised blocks, farther before nearer. Each block shows the side
 * faces whose outward normal looks towards the eye (back faces are culled),
 * the farther face first, then the top face. A block with a footprint corner
 * under the near clip is not drawn and one Notice names the prop.
 */
export function drawRaisedBlocks(
  canvas: CanvasInterface,
  blocks: readonly RaisedBlock[],
  view: TiltedGroundView,
  style: ResolvedStyle,
  // Every option is off for now; the detail passes come in later tasks.
  _detail: ResolvedBlockDetail,
): Notice[] {
  if (blocks.length === 0) return [];
  const { camera } = view;
  const tiltDegrees = view.tiltAngleDegrees;
  const ordered = sortByDepth(blocks, camera);
  if (isViewError(ordered)) return [notice(`${ordered.message} The raised blocks were not drawn.`)];
  const eye = eyeGroundPoint(camera, tiltDegrees);
  if (isViewError(eye)) return [notice(`${eye.message} The raised blocks were not drawn.`)];
  const notices: Notice[] = [];
  canvas.save();
  canvas.setStrokeColor(style.roadOutlineColor);
  canvas.setLineWidth(style.propOutlineStyle.widthPx);
  canvas.setLineDash([]);
  canvas.setLineJoin("round");
  for (const block of ordered) {
    if (footprintUnderNearClip(block.prop, view)) {
      notices.push(nearClipPropNotice(block.id));
      continue;
    }
    const corners = propFootprintCorners(block.prop);
    const base: Point[] = [];
    const top: Point[] = [];
    for (const corner of corners) {
      const b = projectTilted(corner, 0, tiltDegrees, camera);
      const t = projectTilted(corner, block.height, tiltDegrees, camera);
      if (isViewError(b) || isViewError(t)) break;
      base.push(b);
      top.push(t);
    }
    if (base.length !== corners.length) {
      notices.push(notice(`The prop "${block.id}" could not be placed on the screen, so it was not drawn.`));
      continue;
    }
    if (block.height > 0) {
      canvas.setFillColor(style.raisedBlockSideColor);
      for (const i of facesTowardsEye(corners, eye, camera)) {
        const j = (i + 1) % base.length;
        tracePolygon(canvas, [base[i]!, base[j]!, top[j]!, top[i]!]);
        canvas.fill();
        canvas.stroke();
      }
    }
    canvas.setFillColor(style.raisedBlockTopColor);
    tracePolygon(canvas, top);
    canvas.fill();
    canvas.stroke();
  }
  canvas.restore();
  return notices;
}

/**
 * The side faces of a footprint (face `i` runs from corner `i` to corner `i+1`)
 * whose outward normal on the ground points towards the eye's ground point,
 * the farther face first. The outward side follows from the sign of the area of
 * the footprint, so the order of the corners does not matter.
 */
function facesTowardsEye(corners: readonly Point[], eye: Point, camera: Camera): number[] {
  let area = 0;
  for (let i = 0; i < corners.length; i++) {
    const a = corners[i]!;
    const b = corners[(i + 1) % corners.length]!;
    area += a.x * b.y - b.x * a.y;
  }
  const side = area >= 0 ? 1 : -1;
  const faces: { index: number; depth: number }[] = [];
  for (let i = 0; i < corners.length; i++) {
    const a = corners[i]!;
    const b = corners[(i + 1) % corners.length]!;
    const nx = side * (b.y - a.y);
    const ny = -side * (b.x - a.x);
    const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    if (nx * (eye.x - mid.x) + ny * (eye.y - mid.y) > 0) {
      const depth = depthOf(mid, camera);
      faces.push({ index: i, depth: typeof depth === "number" ? depth : 0 });
    }
  }
  faces.sort((a, b) => a.depth - b.depth);
  return faces.map((f) => f.index);
}

function tracePolygon(canvas: CanvasInterface, points: readonly Point[]): void {
  canvas.beginPath();
  canvas.moveTo(points[0]!.x, points[0]!.y);
  for (let i = 1; i < points.length; i++) canvas.lineTo(points[i]!.x, points[i]!.y);
  canvas.closePath();
}
