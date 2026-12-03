import { describe, expect, it } from "vitest";
import { Engine } from "../src/engine.js";
import type { Position } from "../src/types.js";

const at = (x: number, y: number): Position => ({ x, y, headingDegrees: 0 });

// Two parts that do not meet: the town road r1 along y 0 with the place at
// its far end, and a quay r2 along y 100 that touches no other road.
const mapText = JSON.stringify({
  formatVersion: 1,
  nodes: [
    { id: "a", x: 0, y: 0 },
    { id: "b", x: 400, y: 0 },
    { id: "c", x: 0, y: 100 },
    { id: "d", x: 400, y: 100 },
  ],
  roads: [
    { id: "r1", fromNodeId: "a", toNodeId: "b", width: 6, kind: "main" },
    { id: "r2", fromNodeId: "c", toNodeId: "d", width: 6, kind: "main" },
  ],
  places: [{ id: "p", name: "P", category: "shop", x: 400, y: 0 }],
  blockedAreas: [],
  props: [],
  style: { colors: {}, lineStyles: {} },
});

/** An engine whose player left r1 for the quay and lost the route there. */
function lostOnTheQuay(): Engine {
  const engine = new Engine();
  expect("map" in engine.loadMap(mapText)).toBe(true);
  engine.feedPosition(at(50, 0), 0);
  expect("parts" in engine.setDestination({ placeId: "p" })).toBe(true);
  engine.feedPosition(at(50, 90), 100);
  engine.feedPosition(at(50, 90), 1100);
  expect(engine.getRerouteCount()).toBe(1);
  expect(engine.getRoute()).toBeUndefined();
  expect(engine.getLastNoWayResult()).toBeDefined();
  return engine;
}

describe("a route lost when a new route could not be found", () => {
  it("comes back once the player is on a road the destination can be reached from", () => {
    const engine = lostOnTheQuay();
    // Back across the open ground to r1 and along it.
    engine.feedPosition(at(50, 60), 1300);
    expect(engine.getRoute()).toBeUndefined();
    engine.feedPosition(at(60, 20), 1500);
    engine.feedPosition(at(80, 0), 1700);
    const route = engine.getRoute();
    expect(route).toBeDefined();
    expect(engine.getLastNoWayResult()).toBeUndefined();
    expect(engine.getRemainingRoute()?.lengthWorldUnits).toBeCloseTo(320, 0);
    expect(engine.getGuidance().distanceLeftWorldUnits).toBeCloseTo(320, 0);
    // The route is then followed and rerouted from like any other.
    engine.feedPosition(at(200, 0), 3000);
    expect(engine.getRemainingRoute()?.lengthWorldUnits).toBeCloseTo(200, 0);
  });

  it("stays lost, with the same answer object, while the player stays on the cut-off part", () => {
    const engine = lostOnTheQuay();
    const answer = engine.getLastNoWayResult();
    for (let x = 50, t = 1200; x <= 350; x += 10, t += 200) engine.feedPosition(at(x, 100), t);
    expect(engine.getRoute()).toBeUndefined();
    expect(engine.getLastNoWayResult()).toBe(answer);
  });

  it("does not look for a route again while the player stays put", () => {
    const engine = lostOnTheQuay();
    const count = engine.getRerouteCount();
    for (let t = 1200; t <= 6000; t += 200) engine.feedPosition(at(50, 90), t);
    expect(engine.getRoute()).toBeUndefined();
    expect(engine.getRerouteCount()).toBe(count);
  });

  it("a destination that had no way from the start is not looked for again", () => {
    const engine = new Engine();
    engine.loadMap(mapText);
    engine.feedPosition(at(50, 100), 0);
    expect("parts" in engine.setDestination({ placeId: "p" })).toBe(false);
    for (let y = 100, t = 100; y >= 0; y -= 10, t += 200) engine.feedPosition(at(50, y), t);
    engine.feedPosition(at(120, 0), 5000);
    expect(engine.getRoute()).toBeUndefined();
  });
});
