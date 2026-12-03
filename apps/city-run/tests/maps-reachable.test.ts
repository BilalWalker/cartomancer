import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { Engine } from "@kit/index.js";

// Every place of every map in `maps/` can be driven to from every other
// place: the game picks its destinations from these places, and a player
// may pick any of them on the full map.

const FILES = ["city", "harbour", "twin", "country", "kingsmere"] as const;

function loaded(name: string): Engine {
  const engine = new Engine();
  const text = readFileSync(new URL(`../maps/${name}.map.json`, import.meta.url), "utf8");
  const result = engine.loadMap(text);
  if ("errors" in result) throw new Error(`load failed: ${JSON.stringify(result.errors)}`);
  return engine;
}

describe("every place of every map can be reached", () => {
  for (const name of FILES) {
    it(`${name}: a route from each place to each other place`, () => {
      const engine = loaded(name);
      const places = engine.getMap()?.places ?? [];
      expect(places.length).toBeGreaterThan(1);
      const noWay: string[] = [];
      for (const from of places) {
        expect(engine.feedPosition({ x: from.x, y: from.y, headingDegrees: 0 }, 0)).toBeUndefined();
        for (const to of places) {
          if (to.id === from.id) continue;
          const result = engine.setDestination({ placeId: to.id });
          if (!("parts" in result)) noWay.push(`${from.id} -> ${to.id}`);
        }
      }
      expect(noWay).toEqual([]);
    });
  }
});
