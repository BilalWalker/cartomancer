// The Building tool: a click puts down one building in the style of the
// Buildings list, turned along the nearest road.

import { describe, expect, it } from "vitest";
import { addStyledBuilding, FACE_ROAD_WITHIN, FILL_STYLES } from "../src/model/fill-buildings.js";
import { createToolState, step } from "../src/model/tool-machine.js";
import type { ToolEvent, ToolState } from "../src/model/tool-machine.js";
import { emptyDocument } from "./generators.js";

const down = (x: number, y: number): ToolEvent => ({ type: "pointerDown", point: { x, y } });
const key = (k: string): ToolEvent => ({ type: "key", key: k });

/** A state with one straight road from (100, 300) to (500, 300), then the Building tool. */
function withRoad(): ToolState {
  let s = step(createToolState(emptyDocument()), key("r")).state;
  s = step(s, down(100, 300)).state;
  s = step(s, down(500, 300)).state;
  s = step(s, key("Enter")).state;
  return step(s, key("g")).state;
}

describe("the Building tool", () => {
  it("puts down one building where clicked, turned along the nearest road, as one History step", () => {
    const s = withRoad();
    expect(s.tool).toBe("building");
    const before = s.doc.props.length;
    const result = step(s, down(300, 330));
    expect(result.state.doc.props).toHaveLength(before + 1);
    const prop = result.state.doc.props.at(-1)!;
    expect([prop.x, prop.y]).toEqual([300, 330]);
    expect(Math.abs(prop.rotationDegrees) % 180).toBeCloseTo(0, 5);
    expect(result.commands.filter((c) => c.type === "commit")).toHaveLength(1);
    expect(result.state.selection).toEqual({ type: "prop", id: prop.id });
  });

  it("follows a turned road, and stays square far from every road", () => {
    let s = step(createToolState(emptyDocument()), key("r")).state;
    s = step(s, down(100, 100)).state;
    s = step(s, down(300, 300)).state;
    s = step(s, key("Enter")).state;
    s = step(s, key("g")).state;
    const near = step(s, down(220, 190)).state.doc.props.at(-1)!;
    expect(Math.abs(near.rotationDegrees) % 180).toBeCloseTo(45, 5);
    const far = step(s, down(100, 100 + FACE_ROAD_WITHIN * 3)).state.doc.props.at(-1)!;
    expect(far.rotationDegrees).toBe(0);
  });

  it("builds in the chosen style: its sizes, a house for a style of houses, one of its colours", () => {
    let s = withRoad();
    s = step(s, { type: "choose", choice: { buildingStyle: "suburb" } }).state;
    const prop = step(s, down(300, 330)).state.doc.props.at(-1)!;
    const style = FILL_STYLES.suburb;
    expect(prop.kind).toBe("house");
    expect(prop.width).toBeGreaterThanOrEqual(style.lot[0]);
    expect(prop.width).toBeLessThanOrEqual(style.lot[1]);
    expect(prop.height).toBeGreaterThanOrEqual(style.depth[0]);
    expect(prop.height).toBeLessThanOrEqual(style.depth[1]);
    expect(prop.blockHeight!).toBeGreaterThanOrEqual(style.height[0]);
    expect(prop.blockHeight!).toBeLessThanOrEqual(style.height[1]);
    expect(style.colors.some(([roof, walls]) => roof === prop.color && walls === prop.sideColor)).toBe(true);
    // The plain style has no colours of its own and builds blocks, not houses.
    const plain = step(withRoad(), down(300, 330)).state.doc.props.at(-1)!;
    expect(plain.kind).toBe("building");
    expect(plain.color).toBeUndefined();
  });

  it("ignores a style that is not one of the list, and a point that is not finite", () => {
    const s = withRoad();
    expect(step(s, { type: "choose", choice: { buildingStyle: "castle" as never } }).state.buildingStyle).toBe("plain");
    const doc = s.doc;
    expect(addStyledBuilding(doc, "town", { x: Number.NaN, y: 3 }).doc).toBe(doc);
  });
});
