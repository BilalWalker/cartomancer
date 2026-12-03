// Fast roads on the plan maps: which roads carry a speed, and that a route
// takes the highway or a main street where that is quicker, though longer.
import { describe, expect, it } from "vitest";

import { Engine, type MapFile, type Route } from "@kit/index.js";
import { HIGHWAY_ROAD_WIDTH, roadSpeed } from "../src/maps/build-plan.js";
import { PLANS } from "../src/maps/index.js";
import { planMapText } from "../src/maps/plan-files.js";

describe("the speed of a road of a map plan", () => {
  it("is 2 on a highway, 1.4 on a main street, 1 on a back street and 0.5 on a footpath", () => {
    expect(roadSpeed("main", HIGHWAY_ROAD_WIDTH)).toBe(2);
    expect(roadSpeed("main", HIGHWAY_ROAD_WIDTH - 1)).toBe(1.4);
    expect(roadSpeed("side", 20)).toBe(1);
    expect(roadSpeed("corridor", 4)).toBe(1);
    expect(roadSpeed("footpath", 4)).toBe(0.5);
  });
});

for (const plan of PLANS) {
  describe(`${plan.id}: fast roads`, () => {
    const text = planMapText(plan);
    const map = JSON.parse(text) as MapFile;
    const plain: MapFile = { ...map, roads: map.roads.map(({ speed: _speed, ...road }) => road) };

    it("gives every road the speed of its kind, and a back street no field at all", () => {
      for (const road of map.roads) {
        const speed = roadSpeed(road.kind, road.width);
        if (speed === 1) expect(road, road.id).not.toHaveProperty("speed");
        else expect(road.speed, road.id).toBe(speed);
      }
      expect(map.roads.some((r) => r.speed !== undefined && r.speed > 1)).toBe(true);
    });

    it("routes at least as far on fast roads as the shortest way does, and for some place further in all", () => {
      const routes = (file: MapFile): Map<string, Route> => {
        const engine = new Engine();
        expect(engine.loadMap(JSON.stringify(file))).not.toHaveProperty("errors");
        const depot = file.places.find((p) => p.id === "depot")!;
        engine.feedPosition({ x: depot.x, y: depot.y, headingDegrees: 0 }, 0);
        const found = new Map<string, Route>();
        for (const place of file.places) {
          if (place.id === "depot") continue;
          const route = engine.setDestination({ placeId: place.id });
          if ("parts" in route) found.set(place.id, route);
        }
        return found;
      };
      const speedOf = new Map(map.roads.map((r) => [r.id, r.speed ?? 1]));
      /** The time a route takes: each stretch's length divided by its road's speed. */
      const time = (route: Route): number =>
        route.parts.reduce((sum, part) => sum + Math.hypot(part.end.x - part.start.x, part.end.y - part.start.y) / (speedOf.get(part.roadId) ?? 1), 0);
      const quick = routes(map);
      const short = routes(plain);
      expect(quick.size).toBe(short.size);
      expect(quick.size).toBeGreaterThanOrEqual(7);
      let longer = 0;
      for (const [id, route] of quick) {
        const shortest = short.get(id)!;
        // Never shorter than the shortest way, and never slower than it.
        expect(route.lengthWorldUnits, id).toBeGreaterThanOrEqual(shortest.lengthWorldUnits - 1e-6);
        expect(time(route), id).toBeLessThanOrEqual(time(shortest) + 1e-6);
        if (route.lengthWorldUnits > shortest.lengthWorldUnits + 1) longer += 1;
      }
      // On a map with a highway the speeds change something: at least one place is reached by a
      // longer, quicker way. (The valley has one main road and few ways round, so nothing changes there.)
      if (map.roads.some((r) => r.width >= HIGHWAY_ROAD_WIDTH)) expect(longer).toBeGreaterThan(0);
    });
  });
}
