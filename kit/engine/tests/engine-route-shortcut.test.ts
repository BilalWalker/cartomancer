import { describe, expect, it } from "vitest";
import { Engine } from "../src/engine.js";
import type { Position } from "../src/types.js";

const at = (x: number, y: number): Position => ({ x, y, headingDegrees: 0 });

/**
 * One way only, shaped like a U: along the top to (300, 0), down, and back
 * along the bottom to the place at (0, gap). The two long legs are `gap` apart.
 */
function uShape(gap: number): Engine {
  const engine = new Engine();
  const loaded = engine.loadMap(
    JSON.stringify({
      formatVersion: 1,
      nodes: [
        { id: "a", x: 0, y: 0 },
        { id: "b", x: 300, y: 0 },
        { id: "c", x: 300, y: gap },
        { id: "d", x: 0, y: gap },
      ],
      roads: [
        { id: "r1", fromNodeId: "a", toNodeId: "b", width: 10, kind: "main" },
        { id: "r2", fromNodeId: "b", toNodeId: "c", width: 10, kind: "main" },
        { id: "r3", fromNodeId: "c", toNodeId: "d", width: 10, kind: "main" },
      ],
      places: [{ id: "p", name: "P", category: "shop", x: 0, y: gap }],
      blockedAreas: [],
      props: [],
      style: { colors: {}, lineStyles: {} },
    }),
  );
  expect("map" in loaded).toBe(true);
  return engine;
}

/** Drives 50 along the top leg, straight across to the bottom leg, and back along it to the place. */
function driveTheShortcut(engine: Engine, gap: number): void {
  let t = 0;
  const feed = (x: number, y: number): void => {
    engine.feedPosition(at(x, y), t);
    t += 1000 / 60;
  };
  feed(0, 0);
  expect("parts" in engine.setDestination({ placeId: "p" })).toBe(true);
  for (let x = 0; x < 50; x += 0.4) feed(x, 0);
  for (let y = 0; y < gap; y += 0.4) feed(50, y);
  for (let x = 50; x > 0; x -= 0.6) feed(x, gap);
  for (let i = 0; i < 60; i++) feed(0, gap);
}

describe("a player who cuts across to a later part of the route", () => {
  for (const gap of [20, 40, 60, 80, 120]) {
    it(`arrives after a shortcut across a U whose legs are ${gap} apart`, () => {
      const engine = uShape(gap);
      driveTheShortcut(engine, gap);
      const guidance = engine.getGuidance();
      expect(guidance.arrived).toBe(true);
      expect(engine.getRemainingRoute()?.lengthWorldUnits ?? 0).toBeLessThanOrEqual(10);
    });
  }

  it("counts the distance left from where the player is on the later leg", () => {
    const engine = uShape(40);
    let t = 0;
    const feed = (x: number, y: number): void => {
      engine.feedPosition(at(x, y), t);
      t += 1000 / 60;
    };
    feed(0, 0);
    engine.setDestination({ placeId: "p" });
    for (let x = 0; x < 50; x += 0.4) feed(x, 0);
    for (let y = 0; y <= 40; y += 0.4) feed(50, y);
    feed(50, 40);
    // On the bottom leg, 50 from the place; the whole route was 640.
    expect(engine.getRemainingRoute()?.lengthWorldUnits).toBeCloseTo(50, 0);
    expect(engine.getRerouteCount()).toBe(0);
  });

  it("does not jump ahead while the player is still on the nearer leg", () => {
    // Legs 12 apart, roads 10 wide: a player on the top leg is within the margin of the bottom leg too.
    const engine = uShape(12);
    engine.feedPosition(at(0, 0), 0);
    engine.setDestination({ placeId: "p" });
    for (let x = 0, t = 16; x <= 100; x += 1, t += 16) engine.feedPosition(at(x, 3), t);
    // 100 along the top leg: 200 + 12 + 300 left.
    expect(engine.getRemainingRoute()?.lengthWorldUnits).toBeCloseTo(512, 0);
  });
});
