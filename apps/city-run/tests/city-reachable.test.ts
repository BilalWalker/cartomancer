import { describe, expect, it } from "vitest";
import { Engine } from "@kit/index.js";
import { layout } from "../src/city-layout.js";
import { buildMap } from "../src/map-builder.js";
import { palette } from "../src/palette.js";

function loadedEngine(): Engine {
  const engine = new Engine();
  const result = engine.loadMap(JSON.stringify(buildMap(layout, palette)));
  if ("errors" in result) {
    throw new Error(`load failed: ${JSON.stringify(result.errors)}`);
  }
  return engine;
}

describe("city map with the real engine", () => {
  it("leaves out at least one street cut by the lake or ridge", () => {
    expect(loadedEngine().getBlockedRoads().length).toBeGreaterThan(0);
  });

  it("has at least one one-way road in the loaded map", () => {
    const map = loadedEngine().getMap();
    expect(map).toBeDefined();
    expect(map?.roads.some((r) => r.oneWay === true)).toBe(true);
  });

  // Feature: city-run, Property 2: every place is reachable from the depot
  // **Validates: Requirements 1.4, 1.6**
  it("finds a route from the depot to every other place", () => {
    const engine = loadedEngine();
    const depot = layout.places.find((p) => p.id === "depot");
    expect(depot).toBeDefined();
    if (!depot) return;
    expect(engine.feedPosition({ x: depot.x, y: depot.y, headingDegrees: 0 }, 0)).toBeUndefined();
    for (const place of layout.places) {
      if (place.id === "depot") continue;
      const result = engine.setDestination({ placeId: place.id });
      expect(result, `place ${place.id}`).toHaveProperty("parts");
    }
  });
});
