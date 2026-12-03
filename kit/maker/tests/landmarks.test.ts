// Ready-made landmarks: what one adds to the Document, where it lands near
// the edge of the map, the map file, and the Block tool dropping one.

import { describe, expect, it } from "vitest";
import { Engine } from "@kit/index.js";

import { addLandmark, isLandmarkKind, LANDMARK_KINDS } from "../src/model/landmarks.js";
import { isBlockProp, wallColour } from "../src/model/props.js";
import { documentToText } from "../src/model/serialize.js";
import { createToolState, step } from "../src/model/tool-machine.js";
import type { ToolState } from "../src/model/tool-machine.js";
import type { Document, Pt } from "../src/model/types.js";
import { landmarkNames, status, toolHints } from "../src/voice.js";
import { emptyDocument } from "./generators.js";

const SIZE = { width: 800, height: 600 };
const blank = (): Document => ({ ...emptyDocument(), size: SIZE });

/** The box round every ground shape and block footprint middle of a Document. */
function reach(doc: Document): { left: number; right: number; top: number; bottom: number } {
  const points: Pt[] = [...(doc.groundAreas ?? []).flatMap((g) => g.polygon), ...doc.props.map((p) => ({ x: p.x, y: p.y }))];
  return {
    left: Math.min(...points.map((p) => p.x)),
    right: Math.max(...points.map((p) => p.x)),
    top: Math.min(...points.map((p) => p.y)),
    bottom: Math.max(...points.map((p) => p.y)),
  };
}

describe("a landmark in the model", () => {
  for (const kind of LANDMARK_KINDS) {
    it(`adds the ${kind} as ground shapes and coloured blocks that the kit reads`, () => {
      const doc = blank();
      const made = addLandmark(doc, kind, { x: 400, y: 300 });
      if ("error" in made) throw new Error(made.error);
      expect(made.grounds.length).toBeGreaterThan(0);
      expect(made.blocks.length).toBeGreaterThan(0);
      expect((made.doc.groundAreas ?? []).map((g) => g.id)).toEqual(made.grounds);
      expect(made.doc.props.map((p) => p.id)).toEqual(made.blocks);
      for (const prop of made.doc.props) {
        expect(isBlockProp(prop)).toBe(true);
        expect(prop.sideColor).toBe(wallColour(prop.color as string));
        expect(prop.blockHeight).toBeGreaterThan(0);
      }
      // Round the point asked for, and nothing on the map before is touched.
      const box = reach(made.doc);
      expect((box.left + box.right) / 2).toBeGreaterThan(330);
      expect((box.left + box.right) / 2).toBeLessThan(470);
      expect(doc.props).toEqual([]);
      expect("errors" in new Engine().loadMap(documentToText(made.doc))).toBe(false);
    });
  }

  it("moves in from the edge so that the whole landmark is inside the map and keeps its form", () => {
    const middle = addLandmark(blank(), "stadium", { x: 400, y: 300 });
    const corner = addLandmark(blank(), "stadium", { x: 795, y: 2 });
    if ("error" in middle || "error" in corner) throw new Error("no landmark");
    const a = reach(middle.doc);
    const b = reach(corner.doc);
    expect(b.right).toBeLessThanOrEqual(800);
    expect(b.top).toBeGreaterThanOrEqual(0);
    expect(b.right - b.left).toBeCloseTo(a.right - a.left, 6);
    expect(b.bottom - b.top).toBeCloseTo(a.bottom - a.top, 6);
    expect(b.right).toBeCloseTo(800, 6);
  });

  it("gives every part an id no other part has, also on a map that has parts already", () => {
    const first = addLandmark(blank(), "park", { x: 200, y: 200 });
    if ("error" in first) throw new Error(first.error);
    const second = addLandmark(first.doc, "farm", { x: 600, y: 400 });
    if ("error" in second) throw new Error(second.error);
    const ids = [...(second.doc.groundAreas ?? []).map((g) => g.id), ...second.doc.props.map((p) => p.id)];
    expect(new Set(ids).size).toBe(ids.length);
    expect(second.doc.props.slice(0, first.doc.props.length)).toEqual(first.doc.props);
  });

  it("refuses an unknown landmark and a point that is not a number", () => {
    const doc = blank();
    expect(addLandmark(doc, "castle" as never, { x: 1, y: 1 })).toEqual({ doc, error: "bad-kind" });
    expect(addLandmark(doc, "park", { x: Number.NaN, y: 1 })).toEqual({ doc, error: "bad-number" });
    expect(isLandmarkKind("farm")).toBe(true);
    expect(isLandmarkKind("building")).toBe(false);
  });
});

describe("the Block tool dropping a landmark", () => {
  const tool = (doc: Document): ToolState => step(createToolState(doc), { type: "choose", choice: { tool: "block" } }).state;
  const choose = (state: ToolState, choice: Parameters<typeof step>[1] extends infer E ? (E extends { type: "choose"; choice: infer C } ? C : never) : never) =>
    step(state, { type: "choose", choice }).state;

  it("drops the chosen landmark at a click as one History step, with nothing selected", () => {
    const state = choose(tool(blank()), { blockLandmark: "tower-square" });
    expect(state.blockLandmark).toBe("tower-square");
    const done = step(state, { type: "pointerDown", point: { x: 400, y: 300 } });
    expect(done.commands).toEqual([{ type: "commit", doc: done.state.doc, label: "landmark" }]);
    expect(done.state.doc.props.length).toBe(2);
    expect((done.state.doc.groundAreas ?? []).length).toBe(3);
    expect(done.state.selection).toBeNull();
    // The tool stays, so the next click drops another.
    expect(done.state.tool).toBe("block");
    const again = step(done.state, { type: "pointerDown", point: { x: 150, y: 150 } });
    expect(again.state.doc.props.length).toBe(4);
  });

  it("goes back to single blocks when a kind of block is chosen", () => {
    let state = choose(tool(blank()), { blockLandmark: "farm" });
    state = choose(state, { blockKind: "tower" });
    expect(state.blockLandmark).toBeNull();
    const done = step(state, { type: "pointerDown", point: { x: 400, y: 300 } });
    expect(done.state.doc.props.map((p) => p.kind)).toEqual(["tower"]);
    expect(done.state.doc.groundAreas ?? []).toEqual([]);
  });

  it("ignores a landmark that is not known, and null leaves the landmarks", () => {
    const state = choose(tool(blank()), { blockLandmark: "park" });
    expect(choose(state, { blockLandmark: "castle" as never }).blockLandmark).toBe("park");
    expect(choose(state, { blockLandmark: null }).blockLandmark).toBeNull();
  });

  it("has its texts", () => {
    for (const kind of LANDMARK_KINDS) expect(landmarkNames[kind]).toContain("Landmark: ");
    expect(status.landmarkAdded).toContain("Landmark added.");
    expect(toolHints.block).toContain("landmark");
  });
});
