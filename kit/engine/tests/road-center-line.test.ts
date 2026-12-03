import { describe, expect, it } from "vitest";

import { Engine, saveMap, type EngineMap, type MapFile } from "../src/index.js";
import { createCamera } from "../src/views/camera.js";
import { CENTER_LINE_SHARE, drawCenterLines, drawRoadFills } from "../src/views/layers-roads.js";
import { RecordingCanvas } from "../src/views/recording-canvas.js";
import { DEFAULT_STYLE } from "../src/views/style.js";
import { drawTiltedRoadFills } from "../src/views/tilted-roads.js";
import { isViewError } from "../src/views/view-errors.js";

const LINE = "#f2b84b";

function file(roads: unknown[]): string {
  return JSON.stringify({
    formatVersion: 1,
    nodes: [
      { id: "a", x: 0, y: -40 },
      { id: "b", x: 100, y: -40 },
      { id: "c", x: 100, y: -140 },
    ],
    roads,
    places: [],
    blockedAreas: [],
    props: [],
    style: { colors: {}, lineStyles: {} },
  });
}

const HIGHWAY = { id: "hw", fromNodeId: "a", toNodeId: "b", width: 16, kind: "main", centerLine: LINE };
const STREET = { id: "st", fromNodeId: "b", toNodeId: "c", width: 8, kind: "side" };

function loaded(roads: unknown[]): EngineMap {
  const engine = new Engine();
  const result = engine.loadMap(file(roads));
  if ("errors" in result) throw new Error(JSON.stringify(result.errors));
  return engine.getMap()!;
}

function camera() {
  const made = createCamera({ centerX: 50, centerY: -60, zoom: 2, rotationDegrees: 0, viewportWidth: 400, viewportHeight: 300 });
  if (isViewError(made)) throw new Error(made.message);
  return made;
}

describe("a road's centre line", () => {
  it("is an optional text the loader keeps and saveMap writes back", () => {
    const map = loaded([HIGHWAY, STREET]);
    const saved = JSON.parse(saveMap(map)) as MapFile;
    expect(saved.roads[0]).toMatchObject({ centerLine: LINE });
    expect(saved.roads[1]).not.toHaveProperty("centerLine");
    for (const bad of [7, "", true]) {
      expect(new Engine().loadMap(file([{ ...HIGHWAY, centerLine: bad }])), String(bad)).toHaveProperty("errors");
    }
  });

  it("is one thin solid stroke along the road, a tenth of its width, after the road fills", () => {
    const map = loaded([HIGHWAY, STREET]);
    const rec = new RecordingCanvas();
    drawRoadFills(rec, map, ["hw", "st"], camera(), DEFAULT_STYLE);
    const strokes = rec.findCalls("stroke");
    const last = strokes[strokes.length - 1]!;
    expect(last.state.strokeColor).toBe(LINE);
    expect(last.state.lineWidth).toBeCloseTo(16 * CENTER_LINE_SHARE, 9);
    expect(strokes.filter((s) => s.state.strokeColor === LINE)).toHaveLength(1);
    const plain = new RecordingCanvas();
    drawRoadFills(plain, loaded([{ ...HIGHWAY, centerLine: undefined }, STREET]), ["hw", "st"], camera(), DEFAULT_STYLE);
    expect(plain.findCalls("stroke")).toHaveLength(strokes.length - 1);
  });

  it("is left off a road that is not in the list, and never thinner than the floor", () => {
    const map = loaded([HIGHWAY, STREET]);
    const none = new RecordingCanvas();
    drawCenterLines(none, map, ["st"], 1);
    expect(none.getCalls()).toHaveLength(0);
    const floor = new RecordingCanvas();
    drawCenterLines(floor, map, ["hw"], 5);
    expect(floor.findCalls("stroke")[0]!.state.lineWidth).toBe(5);
    expect(floor.findCalls("moveTo")[0]!.args).toEqual([0, -40]);
    expect(floor.findCalls("lineTo")[0]!.args).toEqual([100, -40]);
  });

  it("is drawn in a tilted view too, only for the road that has one", () => {
    const view = { camera: camera(), tiltAngleDegrees: 45 };
    const rec = new RecordingCanvas();
    drawTiltedRoadFills(rec, loaded([HIGHWAY, STREET]), ["hw", "st"], view, DEFAULT_STYLE);
    expect(rec.findCalls("stroke").some((s) => s.state.strokeColor === LINE)).toBe(true);
    const plain = new RecordingCanvas();
    drawTiltedRoadFills(plain, loaded([{ ...HIGHWAY, centerLine: undefined }, STREET]), ["hw", "st"], view, DEFAULT_STYLE);
    expect(plain.findCalls("stroke").some((s) => s.state.strokeColor === LINE)).toBe(false);
  });
});
