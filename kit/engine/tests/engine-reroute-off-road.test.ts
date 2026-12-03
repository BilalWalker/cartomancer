import { describe, expect, it } from "vitest";
import { Engine } from "../src/engine.js";
import { Rerouter } from "../src/rerouter.js";
import type { Position, Route } from "../src/types.js";

const at = (x: number, y: number): Position => ({ x, y, headingDegrees: 0 });

// A block of four roads: r1 along the top (y 0), r2 along the bottom (y 100),
// r3 and r4 down the sides. The middle of the block is off every road.
const mapText = JSON.stringify({
  formatVersion: 1,
  nodes: [
    { id: "a", x: 0, y: 0 },
    { id: "b", x: 200, y: 0 },
    { id: "c", x: 0, y: 100 },
    { id: "d", x: 200, y: 100 },
  ],
  roads: [
    { id: "r1", fromNodeId: "a", toNodeId: "b", width: 6, kind: "main" },
    { id: "r2", fromNodeId: "c", toNodeId: "d", width: 6, kind: "main" },
    { id: "r3", fromNodeId: "a", toNodeId: "c", width: 6, kind: "main" },
    { id: "r4", fromNodeId: "b", toNodeId: "d", width: 6, kind: "main" },
  ],
  places: [],
  blockedAreas: [],
  props: [],
  style: { colors: {}, lineStyles: {} },
});

/** An engine whose player set off along r1 to b, then left the road into the block and was rerouted there. */
function reroutedAmongTheBuildings(): Engine {
  const engine = new Engine();
  expect("map" in engine.loadMap(mapText)).toBe(true);
  engine.feedPosition(at(0, 0), 0);
  expect("parts" in engine.setDestination({ point: { x: 200, y: 0 } })).toBe(true);
  // 40 from r1 and 60 from r2: off the route, nearest to r1 at (100, 0).
  engine.feedPosition(at(100, 40), 100);
  engine.feedPosition(at(100, 40), 1100);
  expect(engine.getRerouteCount()).toBe(1);
  return engine;
}

function startOf(route: Route | undefined): { x: number; y: number } | undefined {
  const first = route?.parts[0]?.start;
  return first === undefined ? undefined : { x: Math.round(first.x), y: Math.round(first.y) };
}

describe("rerouting after a new route found off the road", () => {
  it("gives a new route from the road the player drives onto, though they never came back to the last one", () => {
    const engine = reroutedAmongTheBuildings();
    // On through the block to r2, 100 from the new route along r1, and on along r2.
    engine.feedPosition(at(100, 100), 1300);
    engine.feedPosition(at(90, 100), 1500);
    expect(engine.getRerouteCount()).toBe(1);
    engine.feedPosition(at(80, 100), 2600);
    expect(engine.getRerouteCount()).toBe(2);
    expect(startOf(engine.getRoute())).toEqual({ x: 80, y: 100 });
    // The new route is in use: the player on it gets no further route.
    engine.feedPosition(at(100, 100), 3000);
    engine.feedPosition(at(150, 100), 5000);
    expect(engine.getRerouteCount()).toBe(2);
  });

  it("gives no further route to a player who stays put off the road", () => {
    const engine = reroutedAmongTheBuildings();
    for (let t = 1200; t <= 10_000; t += 200) engine.feedPosition(at(100, 40), t);
    expect(engine.getRerouteCount()).toBe(1);
  });

  it("gives no further route to a player who moves about near the same road point", () => {
    const engine = reroutedAmongTheBuildings();
    // Up and down the middle of the block: the nearest road point stays (100, 0).
    for (let t = 1200, k = 0; t <= 10_000; t += 200, k++) engine.feedPosition(at(100, 30 + (k % 3) * 5), t);
    expect(engine.getRerouteCount()).toBe(1);
  });
});

describe("Rerouter.reset", () => {
  const route: Route = {
    parts: [{ roadId: "r", direction: "forward", start: { x: 0, y: 0 }, end: { x: 100, y: 0 } }],
    lengthWorldUnits: 100,
    destination: { point: { x: 100, y: 0 } },
  };
  const width = (): number => 6;

  it("times the next stay afresh after a request", () => {
    const rerouter = new Rerouter();
    expect(rerouter.update(route, { x: 50, y: 50 }, 0, width).requestReroute).toBe(false);
    expect(rerouter.update(route, { x: 50, y: 50 }, 1000, width).requestReroute).toBe(true);
    expect(rerouter.waitingForReturn).toBe(true);
    expect(rerouter.update(route, { x: 50, y: 50 }, 5000, width).requestReroute).toBe(false);
    rerouter.reset();
    expect(rerouter.waitingForReturn).toBe(false);
    expect(rerouter.update(route, { x: 50, y: 50 }, 5100, width).requestReroute).toBe(false);
    expect(rerouter.update(route, { x: 50, y: 50 }, 6100, width).requestReroute).toBe(true);
  });
});
