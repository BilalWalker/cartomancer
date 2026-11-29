import { describe, expect, it } from "vitest";
import { Engine } from "@kit/index.js";
import type { Route } from "@kit/index.js";
import { layout } from "../src/city-layout.js";
import { buildMap } from "../src/map-builder.js";
import { palette } from "../src/palette.js";
import { RerouteDetector } from "../src/run/reroute-detector.js";

function fake(initial: number): { count: number; getRerouteCount(): number } {
  return {
    count: initial,
    getRerouteCount() {
      return this.count;
    },
  };
}

describe("RerouteDetector with a fake engine", () => {
  it("reports a higher count once, then not again", () => {
    const engine = fake(0);
    const detector = new RerouteDetector(engine);
    expect(detector.observe()).toBe(false);
    engine.count = 1;
    expect(detector.observe()).toBe(true);
    expect(detector.observe()).toBe(false);
    engine.count = 3;
    expect(detector.observe()).toBe(true);
  });

  it("starts from the engine's current count", () => {
    const detector = new RerouteDetector(fake(4));
    expect(detector.observe()).toBe(false);
  });

  it("takes a lower count as the new baseline without a report", () => {
    const engine = fake(2);
    const detector = new RerouteDetector(engine);
    engine.count = 0;
    expect(detector.observe()).toBe(false);
    engine.count = 1;
    expect(detector.observe()).toBe(true);
  });

  it("reset takes the current count as the baseline", () => {
    const engine = fake(0);
    const detector = new RerouteDetector(engine);
    engine.count = 2;
    detector.reset();
    expect(detector.observe()).toBe(false);
    engine.count = 3;
    expect(detector.observe()).toBe(true);
  });
});

function loadedEngine(): Engine {
  const engine = new Engine();
  const result = engine.loadMap(JSON.stringify(buildMap(layout, palette)));
  if ("errors" in result) throw new Error(`load failed: ${JSON.stringify(result.errors)}`);
  return engine;
}

function distanceToPart(
  p: { x: number; y: number },
  a: { x: number; y: number },
  b: { x: number; y: number },
): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

function distanceToRoute(p: { x: number; y: number }, route: Route): number {
  return Math.min(...route.parts.map((part) => distanceToPart(p, part.start, part.end)));
}

/** Set up: car at the depot, destination a place at least 300 units away. */
function setup(): { engine: Engine; route: Route; clock: { t: number } } {
  const engine = loadedEngine();
  const depot = layout.places.find((p) => p.id === "depot");
  if (!depot) throw new Error("no depot");
  engine.feedPosition({ x: depot.x, y: depot.y, headingDegrees: 0 }, 0);
  const target = layout.places.find(
    (p) => p.id !== "depot" && Math.hypot(p.x - depot.x, p.y - depot.y) >= 300,
  );
  if (!target) throw new Error("no far place");
  const route = engine.setDestination({ placeId: target.id });
  if (!("parts" in route)) throw new Error("no route to the target");
  return { engine, route, clock: { t: 0 } };
}

/** Drive along every part of the route in small steps. */
function driveRoute(engine: Engine, route: Route, clock: { t: number }, onStep: () => void): void {
  for (const part of route.parts) {
    const dx = part.end.x - part.start.x;
    const dy = part.end.y - part.start.y;
    const length = Math.hypot(dx, dy);
    const heading = (Math.atan2(dy, dx) * 180) / Math.PI;
    const steps = Math.max(1, Math.ceil(length / 3));
    for (let i = 0; i <= steps; i += 1) {
      const f = i / steps;
      clock.t += 50;
      engine.feedPosition(
        { x: part.start.x + dx * f, y: part.start.y + dy * f, headingDegrees: heading },
        clock.t,
      );
      onStep();
    }
  }
}

describe("RerouteDetector with the real engine on the city map", () => {
  // Feature: city-run, Property 13: No reroute on the route
  // **Validates: Requirements 5.4**
  it("never reports a reroute while the car drives along the route", () => {
    const { engine, route, clock } = setup();
    const detector = new RerouteDetector(engine);
    let reports = 0;
    driveRoute(engine, route, clock, () => {
      if (detector.observe()) reports += 1;
    });
    expect(reports).toBe(0);
    expect(engine.getRerouteCount()).toBe(0);
  });

  // Feature: city-run, Property 14: Reroute detected
  // **Validates: Requirements 5.3**
  it("reports exactly one reroute after the car leaves the route for longer than the delay", () => {
    const { engine, route, clock } = setup();
    const detector = new RerouteDetector(engine);
    const off = layout.nodes
      .map((node) => ({ node, d: distanceToRoute(node, route) }))
      .filter(({ d }) => d > 60)
      .sort((a, b) => a.d - b.d)[0];
    if (!off) throw new Error("no node off the route");
    expect(off.d).toBeGreaterThan(15);

    let reports = 0;
    for (let i = 0; i < 40; i += 1) {
      clock.t += 100; // 4000 ms in all, well beyond the 1000 ms delay
      engine.feedPosition({ x: off.node.x, y: off.node.y, headingDegrees: 0 }, clock.t);
      if (detector.observe()) reports += 1;
    }
    expect(reports).toBe(1);
    expect(engine.getRerouteCount()).toBe(1);
    const fresh = engine.getRoute();
    expect(fresh).toBeDefined();
    const first = fresh?.parts[0];
    expect(first).toBeDefined();
    if (first) {
      expect(Math.hypot(first.start.x - off.node.x, first.start.y - off.node.y)).toBeLessThan(5);
    }
  });

  it("does not report a reroute for a new destination, with or without reset", () => {
    const { engine, route, clock } = setup();
    const withReset = new RerouteDetector(engine);
    const withoutReset = new RerouteDetector(engine);
    const off = layout.nodes.find((node) => distanceToRoute(node, route) > 60);
    if (!off) throw new Error("no node off the route");
    for (let i = 0; i < 20; i += 1) {
      clock.t += 100;
      engine.feedPosition({ x: off.x, y: off.y, headingDegrees: 0 }, clock.t);
    }
    expect(engine.getRerouteCount()).toBe(1);
    expect(withReset.observe()).toBe(true);
    expect(withoutReset.observe()).toBe(true);

    const other = layout.places.find((p) => p.id !== "depot");
    if (!other) throw new Error("no other place");
    const result = engine.setDestination({ placeId: other.id });
    expect("parts" in result).toBe(true);
    expect(engine.getRerouteCount()).toBe(0);
    withReset.reset();
    expect(withReset.observe()).toBe(false);
    expect(withoutReset.observe()).toBe(false);
  });
});
