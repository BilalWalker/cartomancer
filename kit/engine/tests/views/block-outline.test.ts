import { describe, expect, it } from "vitest";
import type { PropData } from "../../src/types.js";
import {
  blockDetailKey,
  DEFAULT_BLOCK_DETAIL,
  drawRaisedBlocks,
  resolveBlockDetail,
  type RaisedBlock,
} from "../../src/views/block-drawing.js";
import { createCamera } from "../../src/views/camera.js";
import { RecordingCanvas } from "../../src/views/recording-canvas.js";
import { DEFAULT_STYLE } from "../../src/views/style.js";
import type { TiltedGroundView } from "../../src/views/tilted-ground.js";
import { isViewError } from "../../src/views/view-errors.js";

function view(): TiltedGroundView {
  const camera = createCamera({ centerX: 0, centerY: 0, zoom: 2, rotationDegrees: 20, viewportWidth: 400, viewportHeight: 300 });
  if (isViewError(camera)) throw new Error(camera.message);
  return { camera, tiltAngleDegrees: 45 };
}

function blockOf(id: string, x: number, y: number, size: number, height: number): RaisedBlock {
  const prop: PropData = { id, kind: "building", x, y, width: size, height: size, rotationDegrees: 0 };
  return { id, ground: { x, y }, prop, height };
}

const BLOCKS = [blockOf("a", 0, -30, 8, 10), blockOf("b", 20, -50, 8, 14), blockOf("c", -25, -45, 10, 6)];

describe("the outline of raised blocks", () => {
  it("is on by default: the resolved detail and its key are as they always were", () => {
    expect(resolveBlockDetail(undefined)).toEqual({ windows: false, roofRim: false, shadow: false });
    expect(resolveBlockDetail({ outline: true })).toEqual({ windows: false, roofRim: false, shadow: false });
    expect(blockDetailKey(resolveBlockDetail({ outline: true }))).toBe("w0r0s0");
  });

  it("is off only for `false`, and that changes the cache key", () => {
    expect(resolveBlockDetail({ outline: false })).toEqual({ windows: false, roofRim: false, shadow: false, outline: false });
    expect(blockDetailKey(resolveBlockDetail({ outline: false }))).toBe("w0r0s0o0");
    expect(blockDetailKey(resolveBlockDetail({ shadow: true, outline: false }))).toBe("w0r0s1o0");
  });

  it("strokes every wall and roof when on, and nothing when off, with the same fills", () => {
    const on = new RecordingCanvas();
    expect(drawRaisedBlocks(on, BLOCKS, view(), DEFAULT_STYLE, DEFAULT_BLOCK_DETAIL)).toEqual([]);
    const off = new RecordingCanvas();
    expect(drawRaisedBlocks(off, BLOCKS, view(), DEFAULT_STYLE, resolveBlockDetail({ outline: false }))).toEqual([]);
    const fillsOn = on.findCalls("fill");
    const fillsOff = off.findCalls("fill");
    expect(fillsOn.length).toBeGreaterThanOrEqual(BLOCKS.length * 2);
    expect(on.findCalls("stroke")).toHaveLength(fillsOn.length);
    expect(off.findCalls("stroke")).toHaveLength(0);
    expect(fillsOff.map((c) => c.state.fillColor)).toEqual(fillsOn.map((c) => c.state.fillColor));
    const path = (rec: RecordingCanvas): unknown[][] =>
      rec.getCalls().filter((c) => c.op === "moveTo" || c.op === "lineTo").map((c) => c.args);
    expect(path(off)).toEqual(path(on));
  });

  it("still strokes the roof rim when the rim is asked for", () => {
    const rec = new RecordingCanvas();
    drawRaisedBlocks(rec, [blockOf("wide", 0, -40, 30, 10)], view(), DEFAULT_STYLE, resolveBlockDetail({ roofRim: true, outline: false }));
    const strokes = rec.findCalls("stroke");
    expect(strokes).toHaveLength(1);
    expect(strokes[0]!.state.strokeColor).toBe(DEFAULT_STYLE.raisedBlockRoofRimColor);
  });
});
