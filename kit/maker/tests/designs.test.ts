// Building designs: the ready-made ones, putting a design down, checking a
// design read back from storage, and the Building tool with a design.

import { describe, expect, it } from "vitest";
import { Engine } from "@kit/index.js";
import { addDesignedBuilding, checkDesign, designHeight, PRESET_IDS, PRESETS, shapeOf } from "../src/model/designs.js";
import type { BuildingDesign } from "../src/model/designs.js";
import { documentToText } from "../src/model/serialize.js";
import { createToolState, step } from "../src/model/tool-machine.js";
import type { ToolEvent } from "../src/model/tool-machine.js";
import { emptyDocument } from "./generators.js";

const down = (x: number, y: number): ToolEvent => ({ type: "pointerDown", point: { x, y } });
const key = (k: string): ToolEvent => ({ type: "key", key: k });

describe("building designs", () => {
  it("has ready-made designs from a plain cube to towers, each one a usable design", () => {
    expect(PRESET_IDS).toEqual(["cube", "cuboid", "house", "terrace", "spireTower", "stepped", "podium"]);
    for (const id of PRESET_IDS) expect(checkDesign(PRESETS[id]), id).toEqual(PRESETS[id]);
    expect(shapeOf(PRESETS.cube)).toBeUndefined();
    expect(shapeOf(PRESETS.spireTower)).toEqual({ tiers: [{ inset: 3, height: 14 }], roof: "spire", spireHeight: 28 });
    expect(designHeight(PRESETS.stepped)).toBe(30 + 20 + 14 + 10);
  });

  it("puts a design down as one prop of its kind, size, colours and shape, in a map the kit loads", () => {
    const doc = emptyDocument();
    const { doc: next, prop } = addDesignedBuilding(doc, PRESETS.spireTower, { x: 300, y: 200 });
    expect(prop).toMatchObject({ kind: "tower", x: 300, y: 200, width: 18, height: 18, blockHeight: 44, color: "#c8ccd2", sideColor: "#9fb3c8" });
    expect(prop!.shape).toEqual(shapeOf(PRESETS.spireTower));
    expect(next.props).toHaveLength(doc.props.length + 1);
    const engine = new Engine();
    expect("errors" in engine.loadMap(documentToText(next))).toBe(false);
    expect(engine.getMap()!.props.at(-1)!.shape).toEqual(prop!.shape);
    expect(addDesignedBuilding(doc, PRESETS.cube, { x: Number.NaN, y: 0 }).doc).toBe(doc);
  });

  it("refuses a design with a bad field", () => {
    const good = PRESETS.stepped;
    const bad: Partial<BuildingDesign>[] = [
      { kind: "castle" as never },
      { width: 0 },
      { height: 5000 },
      { roof: "dome" as never },
      { spireHeight: -1 },
      { roofColor: "red" },
      { wallColor: "#12345" },
      { tiers: [{ inset: -1, height: 4 }] },
      { tiers: [{ inset: 1, height: 0 }] },
      { tiers: Array.from({ length: 13 }, () => ({ inset: 0, height: 2 })) },
      { name: "x".repeat(41) },
    ];
    for (const change of bad) expect(checkDesign({ ...good, ...change }), JSON.stringify(change)).toBeUndefined();
    expect(checkDesign(null)).toBeUndefined();
    expect(checkDesign("tower")).toBeUndefined();
    expect(checkDesign({ ...good, name: "My tower" })?.name).toBe("My tower");
  });

  it("lets the Building tool put down the chosen design, and the style again when it is cleared", () => {
    let s = step(createToolState(emptyDocument()), key("g")).state;
    s = step(s, { type: "choose", choice: { buildingDesign: PRESETS.podium } }).state;
    const placed = step(s, down(300, 300)).state.doc.props.at(-1)!;
    expect(placed.shape).toEqual(shapeOf(PRESETS.podium));
    // A design that does not pass the check is not taken.
    expect(step(s, { type: "choose", choice: { buildingDesign: { ...PRESETS.cube, width: -3 } } }).state.buildingDesign).toEqual(PRESETS.podium);
    s = step(s, { type: "choose", choice: { buildingDesign: null } }).state;
    const plain = step(s, down(300, 300)).state.doc.props.at(-1)!;
    expect(plain.shape).toBeUndefined();
  });
});
