import { describe, expect, it } from "vitest";
import type { PropData } from "../../src/types.js";
import { drawRaisedBlocks, touchingOrder, type RaisedBlock } from "../../src/views/block-drawing.js";
import { createCamera } from "../../src/views/camera.js";
import { RecordingCanvas } from "../../src/views/recording-canvas.js";
import { DEFAULT_STYLE } from "../../src/views/style.js";
import { propFootprintCorners, type TiltedGroundView } from "../../src/views/tilted-ground.js";
import { eyeGroundPoint } from "../../src/views/tilted-projection.js";
import { isViewError } from "../../src/views/view-errors.js";
import { DEFAULT_BLOCK_DETAIL } from "../../src/views/block-drawing.js";

const TILT = 45;

function viewAt(centerX: number, rotationDegrees = 0): TiltedGroundView {
  const camera = createCamera({
    centerX,
    centerY: 0,
    zoom: 2,
    rotationDegrees,
    viewportWidth: 400,
    viewportHeight: 300,
  });
  if (isViewError(camera)) throw new Error(camera.message);
  return { camera, tiltAngleDegrees: TILT };
}

/** A block given by its ground rectangle (west, north, east, south edges). */
function box(id: string, west: number, north: number, east: number, south: number, height: number): RaisedBlock {
  const x = (west + east) / 2;
  const y = (north + south) / 2;
  const prop: PropData = {
    id,
    kind: "building",
    x,
    y,
    width: east - west,
    height: south - north,
    rotationDegrees: 0,
  };
  return { id, ground: { x, y }, prop, height };
}

interface Drawn {
  kind: "side" | "top";
  cx: number;
  cy: number;
}

/** Every raised-block face filled, in drawing order, with its screen centre. */
function drawn(blocks: RaisedBlock[], view: TiltedGroundView): Drawn[] {
  const canvas = new RecordingCanvas();
  const notices = drawRaisedBlocks(canvas, blocks, view, DEFAULT_STYLE, DEFAULT_BLOCK_DETAIL);
  expect(notices).toEqual([]);
  const faces: Drawn[] = [];
  let points: { x: number; y: number }[] = [];
  for (const call of canvas.getCalls()) {
    if (call.op === "beginPath") points = [];
    else if (call.op === "moveTo" || call.op === "lineTo") {
      points.push({ x: call.args[0] as number, y: call.args[1] as number });
    } else if (call.op === "fill") {
      const kind =
        call.state.fillColor === DEFAULT_STYLE.raisedBlockTopColor
          ? "top"
          : call.state.fillColor === DEFAULT_STYLE.raisedBlockSideColor
            ? "side"
            : undefined;
      if (kind) {
        faces.push({
          kind,
          cx: points.reduce((s, p) => s + p.x, 0) / points.length,
          cy: points.reduce((s, p) => s + p.y, 0) / points.length,
        });
      }
    }
  }
  return faces;
}

function tops(faces: Drawn[]): Drawn[] {
  return faces.filter((f) => f.kind === "top");
}

function sides(faces: Drawn[]): Drawn[] {
  return faces.filter((f) => f.kind === "side");
}

function eyeOf(view: TiltedGroundView) {
  const eye = eyeGroundPoint(view.camera, view.tiltAngleDegrees);
  if (isViewError(eye)) throw new Error(eye.message);
  return eye;
}

describe("touchingOrder", () => {
  const eye = { x: 30, y: 100 };
  const corners = (b: RaisedBlock) => propFootprintCorners(b.prop);

  it("finds a shared edge, and names the block on the eye side as nearer", () => {
    const left = corners(box("l", -8, -48, 0, -40, 5));
    const right = corners(box("r", 0, -48, 8, -40, 5));
    expect(touchingOrder(left, right, eye)).toEqual({ nearer: 1 });
    expect(touchingOrder(right, left, eye)).toEqual({ nearer: 0 });
  });

  it("finds a shared corner", () => {
    const a = corners(box("a", -8, -48, 0, -40, 5));
    const b = corners(box("b", 0, -40, 8, -32, 5));
    expect(touchingOrder(a, b, eye)).toBeDefined();
  });

  it("gives no opinion when the eye is on the shared line", () => {
    const left = corners(box("l", -8, -48, 0, -40, 5));
    const right = corners(box("r", 0, -48, 8, -40, 5));
    expect(touchingOrder(left, right, { x: 0, y: -44 })).toEqual({ nearer: -1 });
  });

  it("finds nothing for blocks that are apart or overlap in area", () => {
    const a = corners(box("a", -8, -48, 0, -40, 5));
    expect(touchingOrder(a, corners(box("b", 1, -48, 9, -40, 5)), eye)).toBeUndefined();
    expect(touchingOrder(a, corners(box("c", -4, -44, 4, -36, 5)), eye)).toBeUndefined();
  });

  it("finds a touch between a turned block and its neighbour", () => {
    const turned: PropData = { id: "t", kind: "building", x: 0, y: -40, width: 8, height: 8, rotationDegrees: 90 };
    const a = corners(box("a", -8, -44, -4, -36, 5));
    expect(touchingOrder(a, propFootprintCorners(turned), eye)).toBeDefined();
  });
});

describe("touching blocks in the tilted view", () => {
  it("step: a block on the eye side of the shared edge is drawn after, whatever its centre depth", () => {
    // The big block's centre is nearer than the small one's, so depth alone puts the
    // small block first; the eye is to the right of x = 0, so the small one must come last.
    const view = viewAt(30);
    expect(eyeOf(view).x).toBeGreaterThan(0);
    const big = box("a-big", -20, -60, 0, -20, 10);
    const small = box("z-small", 0, -66, 8, -50, 6);
    const order = tops(drawn([small, big], view));
    expect(order).toHaveLength(2);
    expect(order[1]!.cx).toBeGreaterThan(order[0]!.cx);
  });

  it("step: the eye on the other side reverses the order", () => {
    const view = viewAt(-30);
    expect(eyeOf(view).x).toBeLessThan(0);
    const big = box("z-big", -20, -60, 0, -20, 10);
    const small = box("a-small", 0, -66, 8, -50, 6);
    const order = tops(drawn([small, big], view));
    expect(order[1]!.cx).toBeLessThan(order[0]!.cx);
  });

  it("L: the leg on the eye side of the shared edge is drawn after the bar, though its centre is deeper", () => {
    // The leg runs far behind the bar, so its centre is deeper than the bar's; the
    // eye is to the right of the shared edge x = 0, so the leg is still drawn last.
    const view = viewAt(30);
    const bar = box("a-bar", -16, -60, 0, -36, 12);
    const leg = box("z-leg", 0, -80, 8, -36, 6);
    const order = tops(drawn([leg, bar], view));
    expect(order[1]!.cx).toBeGreaterThan(order[0]!.cx);
  });

  it("U: the base is drawn after the two legs, and the legs' inner walls show", () => {
    const view = viewAt(0);
    const base = box("a-base", -24, -40, 24, -32, 10);
    const left = box("z-left", -24, -56, -16, -40, 10);
    const right = box("y-right", 16, -56, 24, -40, 10);
    const faces = drawn([base, left, right], view);
    const order = tops(faces);
    expect(order).toHaveLength(3);
    // The base is the lowest top face on the screen and is drawn last.
    const lowest = Math.max(...order.map((t) => t.cy));
    expect(order[2]!.cy).toBe(lowest);
    // Each leg's wall facing the gap, and the base's walls: the legs' south walls
    // are covered by the base (same height), so they are not drawn.
    const legAlone = sides(drawn([left], view)).length;
    const baseAlone = sides(drawn([base], view)).length;
    const rightAlone = sides(drawn([right], view)).length;
    expect(sides(faces)).toHaveLength(legAlone + baseAlone + rightAlone - 2);
  });

  it("corner touch: two blocks sharing only a corner are drawn by the eye side", () => {
    const view = viewAt(30);
    const near = box("a-near", 0, -40, 8, -32, 6);
    const far = box("z-far", -8, -48, 0, -40, 6);
    const order = tops(drawn([far, near], view));
    expect(order[1]!.cy).toBeGreaterThan(order[0]!.cy);
  });

  it("hides a wall that a touching block of equal or greater height covers completely", () => {
    const view = viewAt(0);
    const back = box("back", -8, -56, 8, -40, 8);
    const front = box("front", -8, -40, 8, -24, 12);
    const alone = sides(drawn([back], view)).length + sides(drawn([front], view)).length;
    expect(sides(drawn([back, front], view))).toHaveLength(alone - 1);
  });

  it("draws the taller block's exposed wall above the lower roof", () => {
    const view = viewAt(0);
    const tall = box("tall", -8, -56, 8, -40, 20);
    const low = box("low", -8, -40, 8, -24, 6);
    const faces = drawn([tall, low], view);
    const alone = sides(drawn([tall], view)).length + sides(drawn([low], view)).length;
    // Nothing is hidden, and the lower block's roof is painted after the tall wall.
    expect(sides(faces)).toHaveLength(alone);
    const roof = faces[faces.length - 1]!;
    expect(roof.kind).toBe("top");
    const tallWalls = faces.slice(0, -1).filter((f) => f.kind === "side" && f.cy < roof.cy);
    expect(tallWalls.length).toBeGreaterThan(0);
  });

  it("keeps the order of blocks that do not touch", () => {
    const view = viewAt(30);
    const a = box("z-first", -20, -60, -4, -40, 10);
    const b = box("a-second", 4, -30, 20, -10, 10);
    const order = tops(drawn([b, a], view));
    expect(order[1]!.cy).toBeGreaterThan(order[0]!.cy);
  });
});
