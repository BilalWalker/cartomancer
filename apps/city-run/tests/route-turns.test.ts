// City Run's routes with its cost for turns: fewer corners, hardly longer.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

import { Engine, type MapFile, type Route } from "@kit/index.js";
import { ROUTE_TURN_COST } from "../src/route-options.js";

/** How many times the turn cost each change of direction of a route costs, added up: 1 from 30 degrees, 2 from 135. */
function corners(route: Route): number {
  let count = 0;
  for (let i = 1; i < route.parts.length; i += 1) {
    const a = route.parts[i - 1]!;
    const b = route.parts[i]!;
    const ax = a.end.x - a.start.x;
    const ay = a.end.y - a.start.y;
    const bx = b.end.x - b.start.x;
    const by = b.end.y - b.start.y;
    const cos = (ax * bx + ay * by) / (Math.hypot(ax, ay) * Math.hypot(bx, by));
    const degrees = (Math.acos(Math.min(1, Math.max(-1, cos))) * 180) / Math.PI;
    count += degrees >= 135 ? 2 : degrees >= 30 ? 1 : 0;
  }
  return count;
}

for (const id of ["city", "harbour", "twin", "country"]) {
  describe(`${id}: routes with the cost for turns`, () => {
    const text = readFileSync(fileURLToPath(new URL(`../maps/${id}.map.json`, import.meta.url)), "utf8");
    const routes = (turnCost: number): Map<string, Route> => {
      const engine = new Engine({ turnCost });
      expect(engine.loadMap(text)).not.toHaveProperty("errors");
      const depot = engine.getPlaces().find((p) => p.id === "depot")!;
      engine.feedPosition({ x: depot.x, y: depot.y, headingDegrees: 0 }, 0);
      const found = new Map<string, Route>();
      for (const place of engine.getPlaces()) {
        if (place.id === "depot") continue;
        const route = engine.setDestination({ placeId: place.id });
        if ("parts" in route) found.set(place.id, route);
      }
      return found;
    };

    it("reach every place, with no more corners in all, and never a worse way by time and corners together", () => {
      const speedOf = new Map((JSON.parse(text) as MapFile).roads.map((r) => [r.id, r.speed ?? 1]));
      /** The time a route takes: each stretch's length divided by its road's speed. */
      const time = (route: Route): number =>
        route.parts.reduce((sum, part) => sum + Math.hypot(part.end.x - part.start.x, part.end.y - part.start.y) / (speedOf.get(part.roadId) ?? 1), 0);
      const plain = routes(0);
      const fewer = routes(ROUTE_TURN_COST);
      expect(fewer.size).toBe(plain.size);
      let cornersPlain = 0;
      let cornersFewer = 0;
      for (const [place, route] of fewer) {
        const before = plain.get(place)!;
        cornersPlain += corners(before);
        cornersFewer += corners(route);
        // Without the cost the way is the quickest; with it, the best by time and corners together.
        expect(time(before), place).toBeLessThanOrEqual(time(route) + 1e-6);
        expect(time(route) + ROUTE_TURN_COST * corners(route), place).toBeLessThanOrEqual(time(before) + ROUTE_TURN_COST * corners(before) + 1e-6);
      }
      expect(cornersFewer).toBeLessThanOrEqual(cornersPlain);
    });
  });
}

describe("the cost for turns", () => {
  it("is set on the engine the page makes", () => {
    const main = readFileSync(fileURLToPath(new URL("../src/main.ts", import.meta.url)), "utf8");
    expect(main).toContain("engine.configure({ turnCost: ROUTE_TURN_COST })");
    expect(ROUTE_TURN_COST).toBeGreaterThan(0);
  });
});
