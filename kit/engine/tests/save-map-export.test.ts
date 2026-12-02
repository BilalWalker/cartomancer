// Feature: map-maker, kit change KS0: saveMap is part of the public surface.
// Validates: Requirements 23.1, 23.2, 9.2, 10.7
/// <reference types="vite/client" />
import { describe, expect, it } from "vitest";
import { Engine, saveMap } from "../src/index.js";

// The two shipped maps, read as text by the bundler. The engine has no Node
// type package, so this file must not import node:fs (the typecheck fails).
const shipped = import.meta.glob(
  ["../../../apps/city-run/maps/city.map.json", "../../../apps/room-finder/maps/clinic.map.json"],
  { query: "?raw", import: "default", eager: true },
) as Record<string, string>;
const maps = Object.keys(shipped).sort();

describe("saveMap export", () => {
  it("is a function exported from the index", () => {
    expect(typeof saveMap).toBe("function");
  });

  it("finds both shipped maps", () => {
    expect(maps.length).toBe(2);
  });

  for (const path of maps) {
    it(`${path} loads, saves and parses to the same JSON`, () => {
      const original = shipped[path]!;
      const engine = new Engine();
      const loaded = engine.loadMap(original);
      expect("errors" in loaded).toBe(false);
      const text = saveMap(engine.getMap()!);
      expect(JSON.parse(text)).toEqual(JSON.parse(original));
    });
  }
});
