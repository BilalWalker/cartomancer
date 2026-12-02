import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { Engine } from "@kit/index.js";
import { DEFAULT_START_PLACE } from "../../apps/city-run/src/game.js";
import { CLOSED_ROAD_ID, CLOSURE_PLACE_ID, withStreetClosed } from "../src/core/street-closure.js";

const original = readFileSync(new URL("../../apps/city-run/maps/city.map.json", import.meta.url), "utf8");

function load(text: string): Engine {
  const engine = new Engine();
  const result = engine.loadMap(text);
  if ("errors" in result) throw new Error(JSON.stringify(result.errors));
  return engine;
}

describe("withStreetClosed on the City Run map", () => {
  const closed = withStreetClosed(original);

  it("closes exactly one more road than the lake and ridge already do", () => {
    const before = load(original).getBlockedRoads().map((r) => r.roadId);
    const after = load(closed).getBlockedRoads().map((r) => r.roadId);
    expect(after.filter((id) => !before.includes(id))).toEqual([CLOSED_ROAD_ID]);
    expect(before.filter((id) => !after.includes(id))).toEqual([]);
  });

  it("leaves every place reachable from the depot", () => {
    const engine = load(closed);
    const places = engine.getPlaces();
    const depot = places.find((p) => p.id === DEFAULT_START_PLACE);
    expect(depot).toBeDefined();
    expect(engine.feedPosition({ x: depot!.x, y: depot!.y, headingDegrees: 0 }, 0)).toBeUndefined();
    for (const place of places) {
      if (place.id === DEFAULT_START_PLACE) continue;
      expect(engine.setDestination({ placeId: place.id }), `place ${place.id}`).toHaveProperty("parts");
    }
  });

  it("names a place that exists", () => {
    expect(load(original).getPlaces().some((p) => p.id === CLOSURE_PLACE_ID)).toBe(true);
  });

  it("does not change the original text", () => {
    const copy = original.slice();
    withStreetClosed(original);
    expect(original).toBe(copy);
    expect(load(original).getBlockedRoads().map((r) => r.roadId)).not.toContain(CLOSED_ROAD_ID);
  });
});
