// Shadows in the flat full map (the `flatShadows` option): each raised block
// throws a shadow on the ground and the roads, and the blocks are drawn after
// the roads so each stands on the shadows.

import { describe, expect, it } from "vitest";
import type { EngineMap, PropData } from "../../src/types.js";
import { drawFlatBlockShadows, SHADOW_DIRECTION, SHADOW_LENGTH_FRACTION } from "../../src/views/block-drawing.js";
import { FullMap, type FullMapState } from "../../src/views/full-map.js";
import { RecordingCanvas } from "../../src/views/recording-canvas.js";
import { DEFAULT_STYLE } from "../../src/views/style.js";
import { isViewError } from "../../src/views/view-errors.js";
import { smallTown } from "./helpers/small-town.js";

const STATE: FullMapState = { position: { x: 10, y: 0, headingDegrees: 0 }, remainingRoute: undefined };

/** The small town with two raised blocks and one flat prop. */
function town(): EngineMap {
  const map = smallTown();
  map.props.push(
    { id: "b1", kind: "building", x: 20, y: 60, width: 14, height: 10, rotationDegrees: 0 },
    { id: "b2", kind: "tower", x: 82, y: 82, width: 8, height: 8, rotationDegrees: 0 },
  );
  return map;
}

/** Every call of the canvas and of its layers, in order, layers after the canvas. */
function calls(options: Parameters<typeof FullMap.create>[1] = {}, map: EngineMap = town()) {
  const view = FullMap.create(map, { width: 300, height: 300, ...options });
  if (isViewError(view)) throw new Error(view.message);
  const canvas = new RecordingCanvas();
  const result = view.draw(canvas, STATE, 0);
  if (isViewError(result)) throw new Error(result.message);
  return [canvas, ...canvas.getLayers().map((l) => l.canvas)].flatMap((c) => c.getCalls());
}

const shadowFills = (list: ReturnType<typeof calls>): number =>
  list.filter((c) => c.op === "fill" && c.state.fillColor === DEFAULT_STYLE.raisedBlockShadowColor).length;

describe("the flatShadows option of the full map", () => {
  it("is off by default: no fill in the shadow colour, and `false` draws what no option draws", () => {
    const plain = calls();
    expect(shadowFills(plain)).toBe(0);
    expect(JSON.stringify(calls({ flatShadows: false }).map((c) => [c.op, c.args.length]))).toBe(
      JSON.stringify(plain.map((c) => [c.op, c.args.length])),
    );
  });

  it("draws all shadows in one fill, after the roads and before the blocks", () => {
    const list = calls({ flatShadows: true });
    expect(shadowFills(list)).toBe(1);
    const shadowAt = list.findIndex((c) => c.op === "fill" && c.state.fillColor === DEFAULT_STYLE.raisedBlockShadowColor);
    // Every road stroke of the still layer comes before the shadow fill.
    const lastRoadStroke = list.map((c, i) => (c.op === "stroke" && i < shadowAt ? i : -1)).filter((i) => i >= 0);
    expect(lastRoadStroke.length).toBeGreaterThan(0);
    // The two blocks are filled after it, in the prop colour: both in one path with one fill and
    // one stroke, four corners each.
    const after = list.slice(shadowAt + 1);
    const blockFills = after.filter((c) => c.op === "fill" && c.state.fillColor === DEFAULT_STYLE.propColor);
    expect(blockFills).toHaveLength(1);
    const fillAt = after.indexOf(blockFills[0]!);
    const path = after.slice(0, fillAt);
    expect(path.filter((c) => c.op === "moveTo")).toHaveLength(2);
    // Three sides and the line back to the first corner, for each; no closePath in a long path.
    expect(path.filter((c) => c.op === "lineTo")).toHaveLength(8);
    expect(path.filter((c) => c.op === "closePath")).toHaveLength(0);
    expect(after[fillAt + 1]!.op).toBe("stroke");
    // The first block (14 by 10 about 20, 60) has its corners where its footprint is.
    const corners = path.filter((c) => c.op === "moveTo" || c.op === "lineTo").slice(0, 4).map((c) => [c.args[0], c.args[1]]);
    expect(corners).toEqual([[13, 55], [27, 55], [27, 65], [13, 65]]);
    // And no block is filled before the shadows: with shadows, they wait for the roads.
    const plainBlocks = calls().filter((c) => c.op === "fill" && c.state.fillColor === DEFAULT_STYLE.propColor).length;
    const before = list.filter((c, i) => i < shadowAt && c.op === "fill" && c.state.fillColor === DEFAULT_STYLE.propColor).length;
    expect(before).toBe(plainBlocks - 2);
  });

  it("draws no shadow on a map without raised blocks, and none in the tilted map", () => {
    expect(shadowFills(calls({ flatShadows: true }, smallTown()))).toBe(0);
    expect(shadowFills(calls({ flatShadows: true, tilted: true }))).toBe(0);
  });
});

describe("drawFlatBlockShadows", () => {
  const prop: PropData = { id: "b", kind: "building", x: 0, y: 0, width: 20, height: 10, rotationDegrees: 0 };

  it("reaches from the footprint towards the shadow direction, by half the height of the block", () => {
    const canvas = new RecordingCanvas();
    drawFlatBlockShadows(canvas, DEFAULT_STYLE, [{ prop, height: 40 }]);
    const points = canvas
      .getCalls()
      .filter((c) => c.op === "moveTo" || c.op === "lineTo")
      .map((c) => ({ x: c.args[0] as number, y: c.args[1] as number }));
    const reach = SHADOW_LENGTH_FRACTION * 40;
    const xs = points.map((p) => p.x);
    const ys = points.map((p) => p.y);
    expect(Math.min(...xs)).toBeCloseTo(-10, 9);
    expect(Math.min(...ys)).toBeCloseTo(-5, 9);
    expect(Math.max(...xs)).toBeCloseTo(10 + SHADOW_DIRECTION.x * reach, 9);
    expect(Math.max(...ys)).toBeCloseTo(5 + SHADOW_DIRECTION.y * reach, 9);
    // A rectangle swept along a diagonal: six corners.
    expect(points).toHaveLength(6);
    expect(canvas.findCalls("fill")).toHaveLength(1);
  });

  it("throws a longer shadow for a taller block, one fill for any number, and none for no height", () => {
    const farthest = (height: number): number => {
      const canvas = new RecordingCanvas();
      drawFlatBlockShadows(canvas, DEFAULT_STYLE, [{ prop, height }]);
      return Math.max(...canvas.findCalls("lineTo").map((c) => c.args[0] as number));
    };
    expect(farthest(80)).toBeGreaterThan(farthest(20));
    const many = new RecordingCanvas();
    drawFlatBlockShadows(many, DEFAULT_STYLE, [
      { prop, height: 30 },
      { prop: { ...prop, id: "c", x: 100 }, height: 30 },
      { prop: { ...prop, id: "d", x: 200 }, height: 0 },
    ]);
    expect(many.findCalls("fill")).toHaveLength(1);
    expect(many.findCalls("moveTo")).toHaveLength(2);
    expect(many.findCalls("closePath")).toHaveLength(0);
    const none = new RecordingCanvas();
    drawFlatBlockShadows(none, DEFAULT_STYLE, [{ prop, height: 0 }]);
    expect(none.getCalls()).toHaveLength(0);
  });
});
