import { describe, expect, it } from "vitest";

import { Engine, saveMap, type MapFile, type PropData } from "../src/index.js";
import { DEFAULT_BLOCK_DETAIL, drawRaisedBlocks, type RaisedBlock } from "../src/views/block-drawing.js";
import { createCamera } from "../src/views/camera.js";
import { drawFlatProps } from "../src/views/layers-areas.js";
import { RecordingCanvas } from "../src/views/recording-canvas.js";
import { DEFAULT_STYLE } from "../src/views/style.js";
import { isViewError } from "../src/views/view-errors.js";

const BASE: PropData = { id: "b", kind: "building", x: 0, y: -40, width: 10, height: 10, rotationDegrees: 0, blockHeight: 12 };

function file(prop: unknown): string {
  return JSON.stringify({
    formatVersion: 1,
    nodes: [],
    roads: [],
    places: [],
    blockedAreas: [],
    props: [prop],
    style: { colors: {}, lineStyles: {} },
  });
}

function camera() {
  const made = createCamera({ centerX: 0, centerY: 0, zoom: 2, rotationDegrees: 0, viewportWidth: 400, viewportHeight: 300 });
  if (isViewError(made)) throw new Error(made.message);
  return made;
}

function fillsOf(prop: PropData): string[] {
  const rec = new RecordingCanvas();
  const block: RaisedBlock = { id: prop.id, ground: { x: prop.x, y: prop.y }, prop, height: 12 };
  drawRaisedBlocks(rec, [block], { camera: camera(), tiltAngleDegrees: 45 }, DEFAULT_STYLE, DEFAULT_BLOCK_DETAIL);
  return rec.findCalls("fill").map((c) => c.state.fillColor as string);
}

describe("a prop's own colours", () => {
  it("are optional texts the loader keeps and saveMap writes back", () => {
    const engine = new Engine();
    expect(engine.loadMap(file(BASE))).not.toHaveProperty("errors");
    expect(JSON.parse(saveMap(engine.getMap()!)).props[0]).not.toHaveProperty("color");
    const painted = { ...BASE, color: "#8fb0cf", sideColor: "#6588aa" };
    expect(engine.loadMap(file(painted))).not.toHaveProperty("errors");
    const saved = (JSON.parse(saveMap(engine.getMap()!)) as MapFile).props[0]!;
    expect(saved).toMatchObject({ color: "#8fb0cf", sideColor: "#6588aa" });
  });

  it("are refused when they are not a non-empty text", () => {
    for (const bad of [{ color: 7 }, { color: "" }, { sideColor: false }, { sideColor: "" }]) {
      const result = new Engine().loadMap(file({ ...BASE, ...bad }));
      expect(result, JSON.stringify(bad)).toHaveProperty("errors");
    }
  });

  it("paint the roof and the walls of a raised block; the style's colours are used without them", () => {
    const plain = fillsOf(BASE);
    expect(new Set(plain)).toEqual(new Set([DEFAULT_STYLE.raisedBlockSideColor, DEFAULT_STYLE.raisedBlockTopColor]));
    const painted = fillsOf({ ...BASE, color: "#8fb0cf", sideColor: "#6588aa" });
    expect(painted).toHaveLength(plain.length);
    expect(new Set(painted)).toEqual(new Set(["#6588aa", "#8fb0cf"]));
    expect(painted[painted.length - 1]).toBe("#8fb0cf");
    // A roof colour alone keeps the style's walls.
    expect(new Set(fillsOf({ ...BASE, color: "#8fb0cf" }))).toEqual(new Set([DEFAULT_STYLE.raisedBlockSideColor, "#8fb0cf"]));
  });

  it("paint the footprint in a flat view", () => {
    const rec = new RecordingCanvas();
    drawFlatProps(rec, DEFAULT_STYLE, [{ ...BASE, color: "#8fb0cf" }, { ...BASE, id: "c", x: 30 }], 2);
    expect(rec.findCalls("fill").map((c) => c.state.fillColor)).toEqual(["#8fb0cf", DEFAULT_STYLE.propColor]);
  });
});
