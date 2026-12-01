import { describe, expect, it } from "vitest";
import type { PropData } from "../../src/types.js";
import {
  blockDetailKey,
  DEFAULT_BLOCK_DETAIL,
  drawRaisedBlocks,
  resolveBlockDetail,
  type RaisedBlock,
  type ResolvedBlockDetail,
} from "../../src/views/block-drawing.js";
import { createCamera } from "../../src/views/camera.js";
import { RecordingCanvas } from "../../src/views/recording-canvas.js";
import { DEFAULT_STYLE } from "../../src/views/style.js";
import { nearClipPropNotice, type TiltedGroundView } from "../../src/views/tilted-ground.js";
import { isViewError } from "../../src/views/view-errors.js";
import { topFaces } from "./helpers/tilted-faces.js";

function viewAt(tiltAngleDegrees: number): TiltedGroundView {
  const camera = createCamera({
    centerX: 0,
    centerY: 0,
    zoom: 2,
    rotationDegrees: 0,
    viewportWidth: 400,
    viewportHeight: 300,
  });
  if (isViewError(camera)) throw new Error(camera.message);
  return { camera, tiltAngleDegrees };
}

function blockOf(id: string, x: number, y: number, size: number, height: number): RaisedBlock {
  const prop: PropData = { id, kind: "building", x, y, width: size, height: size, rotationDegrees: 0 };
  return { id, ground: { x, y }, prop, height };
}

describe("block detail options", () => {
  it("has every option off by default", () => {
    expect(DEFAULT_BLOCK_DETAIL).toEqual({ windows: false, roofRim: false, shadow: false });
  });

  it("fills in absent fields with false", () => {
    expect(resolveBlockDetail(undefined)).toEqual(DEFAULT_BLOCK_DETAIL);
    expect(resolveBlockDetail({})).toEqual(DEFAULT_BLOCK_DETAIL);
    expect(resolveBlockDetail({ roofRim: true })).toEqual({ windows: false, roofRim: true, shadow: false });
    expect(resolveBlockDetail({ windows: true, roofRim: false, shadow: true })).toEqual({
      windows: true,
      roofRim: false,
      shadow: true,
    });
  });

  it("returns a new object, so a caller cannot change the defaults", () => {
    const resolved = resolveBlockDetail(undefined);
    expect(resolved).not.toBe(DEFAULT_BLOCK_DETAIL);
  });

  it("writes one canonical key string per combination", () => {
    expect(blockDetailKey(DEFAULT_BLOCK_DETAIL)).toBe("w0r0s0");
    expect(blockDetailKey({ windows: true, roofRim: false, shadow: true })).toBe("w1r0s1");
    expect(blockDetailKey({ windows: true, roofRim: true, shadow: true })).toBe("w1r1s1");
    const keys = new Set<string>();
    for (const windows of [false, true]) {
      for (const roofRim of [false, true]) {
        for (const shadow of [false, true]) {
          const detail: ResolvedBlockDetail = { windows, roofRim, shadow };
          keys.add(blockDetailKey(detail));
        }
      }
    }
    expect(keys.size).toBe(8);
  });
});

describe("drawRaisedBlocks", () => {
  it("makes no call and gives no notice for no blocks", () => {
    const canvas = new RecordingCanvas();
    expect(drawRaisedBlocks(canvas, [], viewAt(35), DEFAULT_STYLE, DEFAULT_BLOCK_DETAIL)).toEqual([]);
    expect(canvas.getCalls()).toHaveLength(0);
  });

  it("draws one top face per block that is in view", () => {
    const canvas = new RecordingCanvas();
    const blocks = [blockOf("a", 0, -30, 8, 10), blockOf("b", 20, -50, 8, 10)];
    expect(drawRaisedBlocks(canvas, blocks, viewAt(35), DEFAULT_STYLE, DEFAULT_BLOCK_DETAIL)).toEqual([]);
    expect(topFaces(canvas)).toHaveLength(2);
  });

  it("skips a block under the near clip with one notice naming it, and still draws the others", () => {
    const canvas = new RecordingCanvas();
    const blocks = [blockOf("huge", 0, 0, 900, 10), blockOf("ahead", 0, -40, 8, 10)];
    const notices = drawRaisedBlocks(canvas, blocks, viewAt(70), DEFAULT_STYLE, DEFAULT_BLOCK_DETAIL);
    expect(notices).toEqual([nearClipPropNotice("huge")]);
    expect(notices[0]!.message).toContain("huge");
    expect(topFaces(canvas)).toHaveLength(1);
  });
});
