import { describe, expect, it } from "vitest";
import { Engine } from "@kit/index.js";

const emptyMapText = JSON.stringify({
  formatVersion: 1,
  nodes: [],
  roads: [],
  places: [],
  blockedAreas: [],
  props: [],
  style: { colors: {}, lineStyles: {} },
});

describe("kit alias", () => {
  it("loads an empty map through the Engine", () => {
    const engine = new Engine();
    const result = engine.loadMap(emptyMapText);
    expect("errors" in result).toBe(false);
    expect(engine.getMap()?.nodes).toEqual([]);
  });
});
