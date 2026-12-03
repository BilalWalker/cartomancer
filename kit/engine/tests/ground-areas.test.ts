import { describe, expect, it } from "vitest";

import { Engine, mirrorMap, saveMap, type GroundAreaData, type MapFile } from "../src/index.js";
import { createCamera } from "../src/views/camera.js";
import { drawGroundAreas } from "../src/views/layers-areas.js";
import { RecordingCanvas } from "../src/views/recording-canvas.js";
import { drawTiltedGroundAreas } from "../src/views/tilted-ground.js";
import { projectTilted } from "../src/views/tilted-projection.js";
import { isViewError } from "../src/views/view-errors.js";

const LAND: GroundAreaData = {
  id: "land",
  color: "#e3e0d8",
  polygon: [
    { x: 0, y: 0 },
    { x: 200, y: 0 },
    { x: 200, y: 120 },
    { x: 0, y: 120 },
  ],
};
const PARK: GroundAreaData = {
  id: "park",
  color: "#a9d391",
  polygon: [
    { x: 40, y: 40 },
    { x: 90, y: 40 },
    { x: 60, y: 90 },
  ],
};

function file(groundAreas?: unknown): MapFile {
  const map = {
    formatVersion: 1,
    nodes: [
      { id: "a", x: 20, y: 60 },
      { id: "b", x: 180, y: 60 },
    ],
    roads: [{ id: "r", fromNodeId: "a", toNodeId: "b", width: 8, kind: "main" }],
    places: [],
    blockedAreas: [],
    props: [],
    ...(groundAreas === undefined ? {} : { groundAreas }),
    style: { colors: {}, lineStyles: {} },
  };
  return map as unknown as MapFile;
}

function load(groundAreas?: unknown) {
  const engine = new Engine();
  return { engine, result: engine.loadMap(JSON.stringify(file(groundAreas))) };
}

describe("ground areas in a map file", () => {
  it("are optional, and are kept on the loaded map in their order", () => {
    expect(load().result).not.toHaveProperty("errors");
    const { engine, result } = load([LAND, PARK]);
    expect(result).not.toHaveProperty("errors");
    expect(engine.getMap()?.groundAreas).toEqual([LAND, PARK]);
  });

  it("block no road, even when a road runs through one", () => {
    const { engine } = load([LAND, PARK]);
    expect(engine.getBlockedRoads()).toEqual([]);
  });

  it("are refused when malformed, with the area named", () => {
    const cases: [unknown, string][] = [
      ["land", "groundAreas"],
      [[7], "ground area 0"],
      [[{ color: "#fff", polygon: LAND.polygon }], "id"],
      [[{ ...LAND, color: "" }], "color"],
      [[{ id: "land", polygon: LAND.polygon }], "color"],
      [[{ ...LAND, polygon: LAND.polygon.slice(0, 2) }], "polygon"],
      [[{ ...LAND, polygon: [{ x: 0, y: 0 }, { x: 1, y: Number.NaN }, { x: 2, y: 2 }] }], "polygon"],
      [[{ ...LAND, polygon: "square" }], "polygon"],
      [[LAND, { ...PARK, id: "land" }], "land"],
    ];
    for (const [areas, word] of cases) {
      const { result } = load(areas);
      expect(result, JSON.stringify(areas)).toHaveProperty("errors");
      if ("errors" in result) expect(JSON.stringify(result.errors)).toContain(word);
    }
  });

  it("survive saving, before the style, and are left out when the map has none", () => {
    const { engine } = load([LAND, PARK]);
    const saved = JSON.parse(saveMap(engine.getMap()!)) as MapFile;
    expect(saved.groundAreas).toEqual([LAND, PARK]);
    expect(Object.keys(saved).indexOf("groundAreas")).toBeLessThan(Object.keys(saved).indexOf("style"));
    const plain = load().engine;
    expect(JSON.parse(saveMap(plain.getMap()!))).not.toHaveProperty("groundAreas");
  });

  it("are mirrored with the map", () => {
    const mirrored = mirrorMap(file([PARK]));
    expect(mirrored.groundAreas?.[0]?.polygon.map((p) => p.x)).toEqual([-40, -90, -60]);
    expect(mirrored.groundAreas?.[0]?.polygon.map((p) => p.y)).toEqual([40, 40, 90]);
    expect(mirrorMap(file())).not.toHaveProperty("groundAreas");
  });
});

describe("drawing ground areas", () => {
  it("fills each area in its colour, in list order, with no outline", () => {
    const rec = new RecordingCanvas();
    drawGroundAreas(rec, [LAND, PARK]);
    const fills = rec.findCalls("fill");
    expect(fills.map((c) => c.state.fillColor)).toEqual([LAND.color, PARK.color]);
    expect(rec.findCalls("stroke")).toHaveLength(0);
    const first = rec.findCalls("moveTo")[0]!;
    expect(first.args).toEqual([0, 0]);
    expect(rec.findCalls("lineTo")).toHaveLength(3 + 2);
  });

  it("draws nothing for no areas and skips an area that cannot be drawn", () => {
    const rec = new RecordingCanvas();
    drawGroundAreas(rec, undefined);
    drawGroundAreas(rec, []);
    drawGroundAreas(rec, [
      { ...LAND, polygon: LAND.polygon.slice(0, 2) },
      { ...LAND, color: "" },
      { ...LAND, polygon: [{ x: 0, y: 0 }, { x: Number.NaN, y: 1 }, { x: 2, y: 2 }] },
    ]);
    expect(rec.getCalls()).toHaveLength(0);
  });

  it("projects every corner exactly in a tilted view", () => {
    const camera = createCamera({ centerX: 65, centerY: 60, zoom: 2, rotationDegrees: 30, viewportWidth: 600, viewportHeight: 400 });
    if (isViewError(camera)) throw new Error(camera.message);
    const rec = new RecordingCanvas();
    drawTiltedGroundAreas(rec, [PARK], { camera, tiltAngleDegrees: 50 });
    expect(rec.findCalls("fill").map((c) => c.state.fillColor)).toEqual([PARK.color]);
    expect(rec.findCalls("stroke")).toHaveLength(0);
    const drawn = [...rec.findCalls("moveTo"), ...rec.findCalls("lineTo")].map((c) => ({ x: c.args[0] as number, y: c.args[1] as number }));
    for (const corner of PARK.polygon) {
      const exact = projectTilted(corner, 0, 50, camera);
      if (isViewError(exact)) throw new Error(exact.message);
      expect(drawn.some((p) => Math.hypot(p.x - exact.x, p.y - exact.y) < 1e-6), JSON.stringify(corner)).toBe(true);
    }
  });

  it("skips an area far outside the ground the tilted view can see, and still draws one in view", () => {
    const camera = createCamera({ centerX: 65, centerY: 60, zoom: 2, rotationDegrees: 30, viewportWidth: 600, viewportHeight: 400 });
    if (isViewError(camera)) throw new Error(camera.message);
    const far: GroundAreaData = { ...PARK, id: "far", polygon: PARK.polygon.map((p) => ({ x: p.x + 90000, y: p.y - 90000 })) };
    const rec = new RecordingCanvas();
    drawTiltedGroundAreas(rec, [far], { camera, tiltAngleDegrees: 50 });
    expect(rec.getCalls()).toHaveLength(0);
    drawTiltedGroundAreas(rec, [far, PARK, far], { camera, tiltAngleDegrees: 50 });
    expect(rec.findCalls("fill")).toHaveLength(1);
    // The same areas again give the same drawing: the remembered boxes change nothing.
    const again = new RecordingCanvas();
    drawTiltedGroundAreas(again, [far, PARK, far], { camera, tiltAngleDegrees: 50 });
    expect(again.getCalls().map((c) => [c.op, c.args])).toEqual(rec.getCalls().map((c) => [c.op, c.args]));
  });

  it("draws nothing tilted for no areas", () => {
    const camera = createCamera({ centerX: 0, centerY: 0, zoom: 1, rotationDegrees: 0, viewportWidth: 300, viewportHeight: 200 });
    if (isViewError(camera)) throw new Error(camera.message);
    const rec = new RecordingCanvas();
    drawTiltedGroundAreas(rec, undefined, { camera, tiltAngleDegrees: 40 });
    drawTiltedGroundAreas(rec, [], { camera, tiltAngleDegrees: 40 });
    expect(rec.getCalls()).toHaveLength(0);
  });
});
