// Reads the painted paths out of a RecordingCanvas call log, and small
// geometry checks on them, for the block detail tests. Screen points are CSS pixels.

import type { PropData } from "../../../src/types.js";
import type { RaisedBlock } from "../../../src/views/block-drawing.js";
import { createCamera, type Point } from "../../../src/views/camera.js";
import type { RecordingCanvas } from "../../../src/views/recording-canvas.js";
import type { TiltedGroundView } from "../../../src/views/tilted-ground.js";
import { isViewError } from "../../../src/views/view-errors.js";

/** One fill or stroke: the colour, the subpaths and the index of the call in the log. */
export interface PaintedPath {
  op: "fill" | "stroke";
  color: string;
  subpaths: Point[][];
  index: number;
}

export function paintedPaths(canvas: RecordingCanvas): PaintedPath[] {
  const painted: PaintedPath[] = [];
  let subpaths: Point[][] = [];
  canvas.getCalls().forEach((call, index) => {
    if (call.op === "beginPath") subpaths = [];
    else if (call.op === "moveTo") subpaths.push([{ x: call.args[0] as number, y: call.args[1] as number }]);
    else if (call.op === "lineTo") {
      subpaths[subpaths.length - 1]?.push({ x: call.args[0] as number, y: call.args[1] as number });
    } else if (call.op === "fill") {
      painted.push({ op: "fill", color: call.state.fillColor, subpaths: subpaths.map((s) => s.slice()), index });
    } else if (call.op === "stroke") {
      painted.push({ op: "stroke", color: call.state.strokeColor, subpaths: subpaths.map((s) => s.slice()), index });
    }
  });
  return painted;
}

/** True when `p` lies inside the convex polygon, or within `tolerance` CSS pixels of its edge. */
export function insideConvex(poly: readonly Point[], p: Point, tolerance: number): boolean {
  let lowest = Infinity;
  let highest = -Infinity;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i]!;
    const b = poly[(i + 1) % poly.length]!;
    const length = Math.hypot(b.x - a.x, b.y - a.y);
    if (length === 0) continue;
    const distance = ((b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x)) / length;
    lowest = Math.min(lowest, distance);
    highest = Math.max(highest, distance);
  }
  return lowest >= -tolerance || highest <= tolerance;
}

/** The smallest width of a convex polygon, over the directions of its edge normals. */
export function narrowestExtent(poly: readonly Point[]): number {
  let smallest = Infinity;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i]!;
    const b = poly[(i + 1) % poly.length]!;
    const length = Math.hypot(b.x - a.x, b.y - a.y);
    if (length === 0) continue;
    const nx = (b.y - a.y) / length;
    const ny = -(b.x - a.x) / length;
    const values = poly.map((p) => p.x * nx + p.y * ny);
    smallest = Math.min(smallest, Math.max(...values) - Math.min(...values));
  }
  return smallest;
}

export interface BlockSpec {
  x: number;
  y: number;
  width: number;
  depth: number;
  rotationDegrees: number;
  height: number;
}

export function raisedBlock(id: string, spec: BlockSpec): RaisedBlock {
  const prop: PropData = {
    id,
    kind: "building",
    x: spec.x,
    y: spec.y,
    width: spec.width,
    height: spec.depth,
    rotationDegrees: spec.rotationDegrees,
  };
  return { id, ground: { x: spec.x, y: spec.y }, prop, height: spec.height };
}

/** A 400 by 300 view centred on the origin. */
export function groundView(tiltAngleDegrees: number, rotationDegrees = 0, zoom = 2): TiltedGroundView {
  const camera = createCamera({
    centerX: 0,
    centerY: 0,
    zoom,
    rotationDegrees,
    viewportWidth: 400,
    viewportHeight: 300,
  });
  if (isViewError(camera)) throw new Error(camera.message);
  return { camera, tiltAngleDegrees };
}
