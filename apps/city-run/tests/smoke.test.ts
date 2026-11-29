import { describe, expect, it } from "vitest";
import { Engine } from "@kit/index.js";

const tinyMap = {
  formatVersion: 1,
  nodes: [
    { id: "a", x: 0, y: 0 },
    { id: "b", x: 100, y: 0 },
  ],
  roads: [{ id: "r1", fromNodeId: "a", toNodeId: "b", width: 8, kind: "main" }],
  places: [{ id: "depot", name: "Depot", category: "base", x: 0, y: 0 }],
  blockedAreas: [],
  props: [],
  style: { colors: {}, lineStyles: {} },
};

describe("city run scaffold", () => {
  it("loads a tiny map through the engine alias", () => {
    const engine = new Engine();
    const result = engine.loadMap(JSON.stringify(tinyMap));
    expect("errors" in result).toBe(false);
    expect(engine.getPlaces().map((p) => p.id)).toEqual(["depot"]);
  });
});
