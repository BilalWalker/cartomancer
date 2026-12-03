// The remaining route as an object: the same one while the player has not
// moved on along the route, so a view can tell that nothing changed.
import { describe, expect, it } from "vitest";

import { Engine } from "../src/index.js";

function engine(): Engine {
  const made = new Engine();
  const result = made.loadMap(
    JSON.stringify({
      formatVersion: 1,
      nodes: [
        { id: "a", x: 0, y: 0 },
        { id: "b", x: 100, y: 0 },
        { id: "c", x: 200, y: 0 },
      ],
      roads: [
        { id: "ab", fromNodeId: "a", toNodeId: "b", width: 8, kind: "main" },
        { id: "bc", fromNodeId: "b", toNodeId: "c", width: 8, kind: "main" },
      ],
      places: [],
      blockedAreas: [],
      props: [],
      style: { colors: {}, lineStyles: {} },
    }),
  );
  if ("errors" in result) throw new Error(JSON.stringify(result.errors));
  return made;
}

describe("the remaining route of a player who stands still", () => {
  it("is the same object on every feed of the same position", () => {
    const e = engine();
    e.feedPosition({ x: 10, y: 0, headingDegrees: 0 }, 0);
    expect(e.setDestination({ point: { x: 200, y: 0 } })).toHaveProperty("parts");
    e.feedPosition({ x: 10, y: 0, headingDegrees: 0 }, 16);
    const first = e.getRemainingRoute();
    expect(first).toBeDefined();
    for (let t = 32; t < 400; t += 16) {
      e.feedPosition({ x: 10, y: 0, headingDegrees: 0 }, t);
      expect(e.getRemainingRoute()).toBe(first);
    }
    // Turning on the spot does not move the player along the route either.
    e.feedPosition({ x: 10, y: 0, headingDegrees: 40 }, 400);
    expect(e.getRemainingRoute()).toBe(first);
  });

  it("is a new, shorter route as soon as the player moves on, with the right start", () => {
    const e = engine();
    e.feedPosition({ x: 10, y: 0, headingDegrees: 0 }, 0);
    e.setDestination({ point: { x: 200, y: 0 } });
    e.feedPosition({ x: 10, y: 0, headingDegrees: 0 }, 16);
    const first = e.getRemainingRoute()!;
    e.feedPosition({ x: 60, y: 0, headingDegrees: 0 }, 32);
    const next = e.getRemainingRoute()!;
    expect(next).not.toBe(first);
    expect(next.lengthWorldUnits).toBeLessThan(first.lengthWorldUnits);
    expect(next.parts[0]!.start.x).toBeCloseTo(60, 6);
    // And it is what a fresh engine fed the same positions gives.
    const fresh = engine();
    fresh.feedPosition({ x: 10, y: 0, headingDegrees: 0 }, 0);
    fresh.setDestination({ point: { x: 200, y: 0 } });
    fresh.feedPosition({ x: 60, y: 0, headingDegrees: 0 }, 32);
    expect(next).toEqual(fresh.getRemainingRoute());
  });

  it("is none after the destination is cleared, and a new one for a new destination", () => {
    const e = engine();
    e.feedPosition({ x: 10, y: 0, headingDegrees: 0 }, 0);
    e.setDestination({ point: { x: 200, y: 0 } });
    e.feedPosition({ x: 10, y: 0, headingDegrees: 0 }, 16);
    const first = e.getRemainingRoute();
    e.clearDestination();
    e.feedPosition({ x: 10, y: 0, headingDegrees: 0 }, 32);
    expect(e.getRemainingRoute()).toBeUndefined();
    e.setDestination({ point: { x: 150, y: 0 } });
    e.feedPosition({ x: 10, y: 0, headingDegrees: 0 }, 48);
    expect(e.getRemainingRoute()).not.toBe(first);
    expect(e.getRemainingRoute()!.lengthWorldUnits).toBeCloseTo(140, 6);
  });
});
