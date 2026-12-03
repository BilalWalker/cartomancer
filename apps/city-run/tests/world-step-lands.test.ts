import { describe, expect, it } from "vitest";
import { Engine } from "@kit/index.js";

import { driveStep, makeDriveWorld } from "../src/driving/world-step.js";

// Two square lands 100 units apart, joined by one road: a bridge over the gap.
const WEST = [
  { x: 0, y: 0 },
  { x: 200, y: 0 },
  { x: 200, y: 200 },
  { x: 0, y: 200 },
];
const EAST = WEST.map((p) => ({ x: p.x + 300, y: p.y }));

function world(withEast: boolean) {
  const engine = new Engine();
  const result = engine.loadMap(
    JSON.stringify({
      formatVersion: 1,
      nodes: [
        { id: "a", x: 20, y: 100 },
        { id: "b", x: 480, y: 100 },
        // Two far props, so the map's extent holds both lands.
      ],
      roads: [{ id: "bridge", fromNodeId: "a", toNodeId: "b", width: 10, kind: "main" }],
      places: [],
      blockedAreas: [],
      props: [
        { id: "nw", kind: "tree", x: -40, y: -40, width: 4, height: 4, rotationDegrees: 0 },
        { id: "se", kind: "tree", x: 540, y: 240, width: 4, height: 4, rotationDegrees: 0 },
      ],
      style: { colors: {}, lineStyles: {} },
    }),
  );
  if ("errors" in result) throw new Error(JSON.stringify(result.errors));
  return withEast ? makeDriveWorld(engine.getMap()!, WEST, [EAST]) : makeDriveWorld(engine.getMap()!, WEST);
}

const GAS = { throttle: true, brake: false, left: false, right: false };

/** Drives from a point with the gas down for a while; returns where the car ends, for each of four headings. */
function reach(w: ReturnType<typeof world>, from: { x: number; y: number }): { x: number; y: number; speed: number }[] {
  return [0, 90, 180, 270].map((headingDegrees) => {
    let car = { x: from.x, y: from.y, headingDegrees, speed: 0 };
    for (let i = 0; i < 400; i += 1) car = driveStep(w, car, GAS, 1000 / 60);
    return car;
  });
}

describe("driving with several lands and a bridge", () => {
  it("keeps other lands off the world unless there are some", () => {
    expect(world(false).otherLands).toBeUndefined();
    expect(world(true).otherLands).toHaveLength(1);
  });

  it("carries the car over the water on the road, and stops it at the road's edge", () => {
    const ends = reach(world(true), { x: 250, y: 100 });
    // Along the bridge the car gets far; across it, it stops within half the road's width.
    expect(ends.filter((c) => Math.abs(c.x - 250) > 60)).toHaveLength(2);
    const across = ends.filter((c) => Math.abs(c.x - 250) <= 60);
    expect(across).toHaveLength(2);
    for (const car of across) {
      expect(Math.abs(car.y - 100)).toBeLessThanOrEqual(5.01);
      expect(car.speed).toBe(0);
    }
  });

  it("lets the car drive on the second land, off the road, up to its shore", () => {
    const ends = reach(world(true), { x: 400, y: 40 });
    for (const car of ends) {
      const onEast = car.x >= 300 && car.x <= 500 && car.y >= 0 && car.y <= 200;
      const onBridge = Math.abs(car.y - 100) <= 5.01;
      expect(onEast || onBridge).toBe(true);
    }
    // It did move about the land: some heading took it more than 30 units.
    expect(ends.some((c) => Math.hypot(c.x - 400, c.y - 40) > 30)).toBe(true);
  });

  it("without the second land the car cannot leave the road there", () => {
    const ends = reach(world(false), { x: 400, y: 100 });
    for (const car of ends) expect(Math.abs(car.y - 100)).toBeLessThanOrEqual(5.01);
  });
});
