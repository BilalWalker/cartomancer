import { describe, expect, it } from "vitest";
import { Engine } from "../../engine/src/index.js";
import { PROBE_POINT_LIMIT, createBenchProbe, routePoints } from "../src/bench-probe.js";
import { townMap } from "../src/town-map.js";

function loaded(): Engine {
  const engine = new Engine();
  const result = engine.loadMap(JSON.stringify(townMap));
  expect("map" in result).toBe(true);
  engine.feedPosition({ x: 0, y: 0, headingDegrees: 0 }, 0);
  return engine;
}

describe("bench probe", () => {
  it("reads an empty state before any destination", () => {
    const probe = createBenchProbe(loaded());
    const state = probe.read();
    expect(state.mapVersion).toBe(1);
    expect(state.position).toEqual({ x: 0, y: 0, headingDegrees: 0 });
    expect(state.routeChanges).toBe(0);
    expect(state.destination).toBeNull();
    expect(state.remainingPoints).toEqual([]);
    expect(state.noWayMessage).toBeNull();
  });

  it("counts a new route and shows the route chain", () => {
    const engine = loaded();
    const probe = createBenchProbe(engine);
    const found = engine.setDestination({ placeId: "p-mill" });
    expect("parts" in found).toBe(true);
    const state = probe.read();
    expect(state.routeChanges).toBe(1);
    expect(state.destination).toEqual({ placeId: "p-mill" });
    expect(state.routeStart).toEqual({ x: 0, y: 0 });
    expect(state.remainingPoints[0]).toEqual({ x: 0, y: 0 });
    expect(state.distanceLeft).toBeGreaterThan(0);
    expect(probe.read().routeChanges).toBe(1);
  });

  it("counts a reroute, and a distance left that fell after moving", () => {
    const engine = loaded();
    const probe = createBenchProbe(engine);
    engine.setDestination({ placeId: "p-mill" });
    const first = probe.read();
    engine.feedPosition({ x: 30, y: 0, headingDegrees: 0 }, 100);
    const moved = probe.read();
    expect(moved.routeChanges).toBe(1);
    expect(moved.distanceLeft!).toBeLessThan(first.distanceLeft!);
    // Far off the route for longer than the delay: one reroute.
    engine.feedPosition({ x: 30, y: 60, headingDegrees: 0 }, 200);
    engine.feedPosition({ x: 30, y: 60, headingDegrees: 0 }, 1300);
    expect(probe.read().routeChanges).toBe(2);
  });

  it("limits the points and lists the places", () => {
    const engine = loaded();
    engine.setDestination({ placeId: "p-mill" });
    const route = engine.getRoute()!;
    expect(routePoints(route, 2).length).toBeLessThanOrEqual(2);
    expect(routePoints(route).length).toBeLessThanOrEqual(PROBE_POINT_LIMIT);
    const places = createBenchProbe(engine).places();
    expect(places.map((p) => p.id)).toContain("p-mill");
  });
});
