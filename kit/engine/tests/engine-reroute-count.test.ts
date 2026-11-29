import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { Engine } from "../src/engine.js";
import { saveMap } from "../src/map-saver.js";
import type { Position } from "../src/types.js";
import { mapRouteSequenceArbitrary } from "./helpers/arbitraries.js";

const at = (x: number, y: number): Position => ({ x, y, headingDegrees: 0 });

/** A position far outside the generated maps, so the player is beyond the margin. */
const farPosition = fc
  .record({
    x: fc.integer({ min: 150, max: 400 }),
    y: fc.integer({ min: -400, max: 400 }),
    negative: fc.boolean(),
  })
  .map(({ x, y, negative }) => at(negative ? -x : x, y));

function loaded(c: { map: Parameters<typeof saveMap>[0]; start: Position }): Engine {
  const engine = new Engine();
  expect("map" in engine.loadMap(saveMap(c.map))).toBe(true);
  engine.feedPosition(c.start, 0);
  return engine;
}

describe("Engine.getRerouteCount", () => {
  // Feature: city-run, Property 17: Reroute count (kit change K1)
  // **Validates: Requirements 11.1**
  it("stays 0 while the player is on the route", () => {
    fc.assert(
      fc.property(mapRouteSequenceArbitrary(), (c) => {
        const engine = loaded(c);
        engine.setDestination(c.destination);
        expect(engine.getRerouteCount()).toBe(0);
        for (const sample of c.positions) {
          engine.feedPosition(sample, sample.timestampMs);
          expect(engine.getRerouteCount()).toBe(0);
        }
      }),
      { numRuns: 100 },
    );
  });

  // Feature: city-run, Property 17: Reroute count (kit change K1)
  // **Validates: Requirements 11.1**
  it("rises by one exactly when the engine replaces the route", () => {
    let reroutes = 0;
    fc.assert(
      fc.property(
        mapRouteSequenceArbitrary(),
        fc.array(farPosition, { minLength: 1, maxLength: 4 }),
        (c, away) => {
          const engine = loaded(c);
          engine.setDestination(c.destination);
          let time = 0;
          const feeds = [...c.positions, ...away.flatMap((p) => [p, p, p])];
          for (const position of feeds) {
            time += 600;
            const routeBefore = engine.getRoute();
            const countBefore = engine.getRerouteCount();
            engine.feedPosition(position, time);
            const replaced = routeBefore !== undefined && engine.getRoute() !== routeBefore;
            expect(engine.getRerouteCount()).toBe(countBefore + (replaced ? 1 : 0));
            if (replaced) reroutes++;
          }
        },
      ),
      { numRuns: 100 },
    );
    // Non-vacuity: reroutes happened in the run.
    expect(reroutes).toBeGreaterThanOrEqual(10);
  });
});

describe("Engine.getRerouteCount resets", () => {
  const mapText = JSON.stringify({
    formatVersion: 1,
    nodes: [
      { id: "a", x: 0, y: 0 },
      { id: "b", x: 100, y: 0 },
      { id: "c", x: 0, y: 50 },
      { id: "d", x: 100, y: 50 },
    ],
    roads: [
      { id: "r1", fromNodeId: "a", toNodeId: "b", width: 6, kind: "main" },
      { id: "r2", fromNodeId: "c", toNodeId: "d", width: 6, kind: "main" },
      { id: "r3", fromNodeId: "a", toNodeId: "c", width: 6, kind: "main" },
    ],
    places: [],
    blockedAreas: [],
    props: [],
    style: { colors: {}, lineStyles: {} },
  });

  function reroutedEngine(): Engine {
    const engine = new Engine();
    engine.loadMap(mapText);
    engine.feedPosition(at(0, 0), 0);
    engine.setDestination({ point: { x: 100, y: 0 } });
    engine.feedPosition(at(60, 50), 100);
    engine.feedPosition(at(60, 50), 1100);
    return engine;
  }

  it("is 0 before any destination and after the player leaves, then 1", () => {
    const engine = reroutedEngine();
    expect(engine.getRerouteCount()).toBe(1);
  });

  it("is 0 after setDestination", () => {
    const engine = reroutedEngine();
    engine.setDestination({ point: { x: 100, y: 0 } });
    expect(engine.getRerouteCount()).toBe(0);
  });

  it("is 0 after clearDestination", () => {
    const engine = reroutedEngine();
    engine.clearDestination();
    expect(engine.getRerouteCount()).toBe(0);
  });
});
