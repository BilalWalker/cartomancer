import { describe, expect, it } from "vitest";
import { Engine } from "@kit/index.js";
import type { EngineMap, Position } from "@kit/index.js";
import { insideBlockedArea, pointInPolygon } from "../src/geometry-helpers.js";
import { clinicLayout } from "../src/map/clinic-layout.js";
import { buildMap } from "../src/map/map-builder.js";
import { palette } from "../src/palette.js";
import { STEP_LENGTH_WORLD_UNITS, stepPosition } from "../src/position/position-step.js";

function loadClinic(): EngineMap {
  const engine = new Engine();
  const result = engine.loadMap(JSON.stringify(buildMap(clinicLayout, palette)));
  expect("errors" in result).toBe(false);
  const map = engine.getMap();
  if (map === undefined) throw new Error("map did not load");
  return map;
}

const map = loadClinic();
const at = (x: number, y: number, headingDegrees: number): Position => ({ x, y, headingDegrees });

function expectNear(actual: Position, x: number, y: number, heading: number): void {
  expect(actual.x).toBeCloseTo(x, 6);
  expect(actual.y).toBeCloseTo(y, 6);
  expect(actual.headingDegrees).toBeCloseTo(heading, 6);
}

describe("STEP_LENGTH_WORLD_UNITS", () => {
  it("is 4", () => {
    expect(STEP_LENGTH_WORLD_UNITS).toBe(4);
  });
});

describe("pointInPolygon", () => {
  const square = [
    { x: 0, y: 0 },
    { x: 10, y: 0 },
    { x: 10, y: 10 },
    { x: 0, y: 10 },
  ];
  it("tells inside, edge and outside apart", () => {
    expect(pointInPolygon({ x: 5, y: 5 }, square)).toBe(true);
    expect(pointInPolygon({ x: 10, y: 5 }, square)).toBe(true);
    expect(pointInPolygon({ x: 11, y: 5 }, square)).toBe(false);
    expect(pointInPolygon({ x: 5, y: 5 }, square.slice(0, 2))).toBe(false);
  });
});

describe("stepPosition along a corridor", () => {
  it("moves forward along the heading and keeps the heading", () => {
    expectNear(stepPosition(map, at(200, 100, 0), "forward", 4), 204, 100, 0);
  });

  it("moves back against the heading and keeps the heading", () => {
    expectNear(stepPosition(map, at(200, 100, 0), "back", 4), 196, 100, 0);
  });

  it("turns in place when no branch exists", () => {
    const next = stepPosition(map, at(200, 100, 0), "left", 4);
    expectNear(next, 200, 100, 270);
  });
});

describe("stepPosition at a junction (node c, 400,300)", () => {
  it("continues straight through when the heading is along a corridor", () => {
    expectNear(stepPosition(map, at(398, 300, 0), "forward", 4), 402, 300, 0);
  });

  it("takes the corridor closest to the heading", () => {
    expectNear(stepPosition(map, at(400, 300, 80), "forward", 4), 400, 304, 90);
    expectNear(stepPosition(map, at(400, 300, 190), "forward", 4), 396, 300, 180);
  });

  it("turns onto a branch to the left and to the right", () => {
    expectNear(stepPosition(map, at(400, 300, 0), "left", 4), 400, 296, 270);
    expectNear(stepPosition(map, at(400, 300, 0), "right", 4), 400, 304, 90);
  });
});

describe("stepPosition at a dead end (node door, 400,560)", () => {
  it("stays at the end when walking on", () => {
    expectNear(stepPosition(map, at(400, 560, 90), "forward", 4), 400, 560, 90);
  });

  it("walks away from the end when stepping back", () => {
    expectNear(stepPosition(map, at(400, 560, 90), "back", 4), 400, 556, 90);
  });

  it("clamps a long step at the end node", () => {
    expectNear(stepPosition(map, at(400, 558, 90), "forward", 10), 400, 560, 90);
  });
});

describe("stepPosition at the wall (corridor c-e-se is left out)", () => {
  it("has the corridor left out of the usable roads", () => {
    expect(map.usableRoadIds.has("c-e-se")).toBe(false);
  });

  it("does not walk into the missing corridor", () => {
    const start = at(700, 300, 90);
    expectNear(stepPosition(map, start, "forward", 4), 700, 300, 90);
  });

  it("still lets the visitor turn onto the open corridor", () => {
    expectNear(stepPosition(map, at(700, 300, 90), "right", 4), 696, 300, 180);
  });

  it("refuses a step that would land inside the blocked area, heading unchanged", () => {
    const stale: EngineMap = { ...map, usableRoadIds: new Set([...map.usableRoadIds, "c-e-se"]) };
    const start = at(700, 392, 90);
    expect(insideBlockedArea(stale, { x: 700, y: 396 })).toBe(true);
    const next = stepPosition(stale, start, "forward", 4);
    expect(next).toBe(start);
  });
});

describe("stepPosition with bad input", () => {
  it("returns the position when the step length is not a finite number", () => {
    const start = at(200, 100, 0);
    expect(stepPosition(map, start, "forward", Number.NaN)).toBe(start);
  });
});
