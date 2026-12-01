// Feature: map-maker, kit change KS0: saveMap is part of the public surface.
// Validates: Requirements 23.1, 23.2, 9.2, 10.7
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { Engine, saveMap } from "../src/index.js";

const repoRoot = resolve(import.meta.dirname, "..", "..", "..");
const maps = ["apps/city-run/maps/city.map.json", "apps/room-finder/maps/clinic.map.json"];

describe("saveMap export", () => {
  it("is a function exported from the index", () => {
    expect(typeof saveMap).toBe("function");
  });

  for (const path of maps) {
    it(`${path} loads, saves and parses to the same JSON`, () => {
      const original = readFileSync(resolve(repoRoot, path), "utf8");
      const engine = new Engine();
      const loaded = engine.loadMap(original);
      expect("errors" in loaded).toBe(false);
      const text = saveMap(engine.getMap()!);
      expect(JSON.parse(text)).toEqual(JSON.parse(original));
    });
  }
});
