import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { Engine } from "@kit/index.js";
import type { EngineMap } from "@kit/index.js";
import { layout } from "../src/city-layout.js";
import { buildMap } from "../src/map-builder.js";
import { palette } from "../src/palette.js";
import type { Car } from "../src/driving/car.js";
import { insideBlockedArea, insideExtent } from "../src/driving/blocked.js";
import { driveStep, makeDriveWorld } from "../src/driving/world-step.js";
import type { Controls } from "../src/input/controls.js";
import { NO_CONTROLS } from "../src/input/controls.js";

const DT = 16.67;

function cityMap(): EngineMap {
  const engine = new Engine();
  const result = engine.loadMap(JSON.stringify(buildMap(layout, palette)));
  if ("errors" in result) throw new Error(`load failed: ${JSON.stringify(result.errors)}`);
  const map = engine.getMap();
  if (map === undefined) throw new Error("no map");
  return map;
}

const world = makeDriveWorld(cityMap());
const GAS: Controls = { ...NO_CONTROLS, throttle: true };

function drive(start: Car, controls: Controls, maxSteps: number): Car {
  let car = start;
  for (let i = 0; i < maxSteps; i += 1) {
    const next = driveStep(world, car, controls, DT);
    if (next.speed === 0 && next.x === car.x && next.y === car.y) return next;
    car = next;
  }
  return car;
}

describe("driveStep", () => {
  it("moves a car on a clear road", () => {
    const start: Car = { x: 300, y: 450, headingDegrees: 0, speed: 0 };
    const next = driveStep(world, start, GAS, DT);
    expect(next.x).toBeGreaterThan(300);
    expect(next.speed).toBeGreaterThan(0);
  });

  it("stops a car that drives into the lake, at its old position, speed 0", () => {
    // The lake's west edge on the row through its middle, found from the map
    // itself, because the town's bend moves the lake with its streets.
    const lake = world.map.blockedAreas.find((a) => a.id === "lake")!;
    const y = lake.polygon.reduce((sum, p) => sum + p.y, 0) / lake.polygon.length;
    let edgeX = Math.min(...lake.polygon.map((p) => p.x)) - 5;
    while (!insideBlockedArea(world.map, { x: edgeX, y })) edgeX += 0.01;
    const start: Car = { x: edgeX - 8, y, headingDegrees: 0, speed: 24 };
    expect(insideBlockedArea(world.map, start)).toBe(false);
    let car = start;
    let stopped: Car | undefined;
    for (let i = 0; i < 400 && stopped === undefined; i += 1) {
      const next = driveStep(world, car, GAS, DT);
      if (next.speed === 0) stopped = next;
      else car = next;
    }
    expect(stopped).toBeDefined();
    expect(stopped).toEqual({ ...car, speed: 0 });
    expect(insideBlockedArea(world.map, car)).toBe(false);
    // It got closer to the lake and stopped within half a unit of its edge.
    expect(car.x).toBeGreaterThan(start.x);
    expect(car.x).toBeLessThan(edgeX + 0.5);
    expect(car.x).toBeGreaterThan(edgeX - 1.5);
  });

  it("stops a car at the extent edge", () => {
    const start: Car = { x: world.extent.minX + 0.2, y: 450, headingDegrees: 180, speed: 24 };
    const end = drive(start, GAS, 100);
    expect(end.speed).toBe(0);
    expect(end.headingDegrees).toBe(180);
    expect(insideExtent(world.extent, end)).toBe(true);
    expect(end.x).toBeLessThan(world.extent.minX + 0.3);
  });
});

const controlsArb = fc.record({
  throttle: fc.boolean(),
  brake: fc.boolean(),
  left: fc.boolean(),
  right: fc.boolean(),
});

const startArb = fc
  .oneof(
    // Anywhere in the extent.
    fc.record({
      x: fc.double({ min: world.extent.minX, max: world.extent.maxX, noNaN: true }),
      y: fc.double({ min: world.extent.minY, max: world.extent.maxY, noNaN: true }),
    }),
    // Near the lake.
    fc.record({
      x: fc.double({ min: 60, max: 240, noNaN: true }),
      y: fc.double({ min: 340, max: 560, noNaN: true }),
    }),
    // Near the ridge.
    fc.record({
      x: fc.double({ min: 980, max: 1230, noNaN: true }),
      y: fc.double({ min: 50, max: 260, noNaN: true }),
    }),
    // Near the extent edge.
    fc.record({
      x: fc.double({ min: world.extent.minX, max: world.extent.minX + 20, noNaN: true }),
      y: fc.double({ min: world.extent.minY, max: world.extent.maxY, noNaN: true }),
    }),
  )
  .filter((p) => !insideBlockedArea(world.map, p) && insideExtent(world.extent, p));

describe("driveStep properties", () => {
  // Feature: city-run, Property 6: Never inside a blocked area
  // **Validates: Requirements 2.8, 2.10**
  it("never puts the car inside a blocked area or outside the extent", () => {
    fc.assert(
      fc.property(
        startArb,
        fc.double({ min: 0, max: 360, noNaN: true }),
        fc.double({ min: -20, max: 60, noNaN: true }),
        fc.array(fc.tuple(controlsArb, fc.integer({ min: 5, max: 20 })), {
          minLength: 5,
          maxLength: 8,
        }),
        (pos, heading, speed, segments) => {
          let car: Car = { x: pos.x, y: pos.y, headingDegrees: heading, speed };
          for (const [controls, repeat] of segments) {
            for (let i = 0; i < repeat; i += 1) {
              car = driveStep(world, car, controls, DT);
              if (insideBlockedArea(world.map, car)) return false;
              if (!insideExtent(world.extent, car)) return false;
            }
          }
          return true;
        },
      ),
      { numRuns: 100 },
    );
  });
});
