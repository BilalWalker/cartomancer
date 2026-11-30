import { describe, expect, it } from "vitest";
import { Engine } from "@kit/index.js";

const tinyMap = {
  formatVersion: 1,
  nodes: [
    { id: "a", x: 0, y: 0 },
    { id: "b", x: 100, y: 0 },
  ],
  roads: [{ id: "r", fromNodeId: "a", toNodeId: "b", width: 6, kind: "corridor" }],
  places: [{ id: "room", name: "Room 1", category: "room", x: 100, y: 0 }],
  blockedAreas: [],
  props: [],
  style: { colors: {}, lineStyles: {} },
};

describe("scaffold", () => {
  it("loads a tiny map through the @kit alias and finds a route", () => {
    const engine = new Engine();
    expect("errors" in engine.loadMap(JSON.stringify(tinyMap))).toBe(false);
    engine.feedPosition({ x: 0, y: 0, headingDegrees: 0 }, 0);
    expect(engine.setDestination({ placeId: "room" })).toHaveProperty("parts");
  });
});
