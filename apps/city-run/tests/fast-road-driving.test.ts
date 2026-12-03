// The car on a fast road: a higher top speed on a highway or a main street,
// and slowing down to the ordinary top speed after leaving one.
import { describe, expect, it } from "vitest";

import { Engine } from "@kit/index.js";
import { FAST_ROAD_MAX, OFF_ROAD_CAP, TOP_SPEED, stepCar, topSpeedOn, type Car } from "../src/driving/car.js";
import { makeSurfaceIndex, roadSurface, roadSurfaceAt } from "../src/driving/surface.js";
import { NO_CONTROLS } from "../src/input/controls.js";

const THROTTLE = { ...NO_CONTROLS, throttle: true };
const START: Car = { x: 0, y: 0, headingDegrees: 0, speed: 0 };

/** The speed after holding the throttle for `seconds` on one surface. */
function cruise(surface: { onRoad: boolean; speed?: number }, seconds: number, from: Car = START): Car {
  let car = from;
  for (let t = 0; t < seconds * 60; t += 1) car = stepCar(car, THROTTLE, 1000 / 60, surface);
  return car;
}

describe("the top speed on a surface", () => {
  it("is the ordinary top speed on a road without a speed, on a slow road and off the road", () => {
    expect(topSpeedOn({ onRoad: true })).toBe(TOP_SPEED);
    expect(topSpeedOn({ onRoad: true, speed: 1 })).toBe(TOP_SPEED);
    expect(topSpeedOn({ onRoad: true, speed: 0.5 })).toBe(TOP_SPEED);
    expect(topSpeedOn({ onRoad: false, speed: 2 })).toBe(TOP_SPEED);
    expect(topSpeedOn({ onRoad: true, speed: Number.NaN })).toBe(TOP_SPEED);
  });

  it("is higher on a fast road: 72 on a main street of 1.4, 90 on a highway of 2, and never above the cap", () => {
    expect(topSpeedOn({ onRoad: true, speed: 1.4 })).toBeCloseTo(72, 9);
    expect(topSpeedOn({ onRoad: true, speed: 2 })).toBeCloseTo(90, 9);
    expect(topSpeedOn({ onRoad: true, speed: 9 })).toBeCloseTo(TOP_SPEED * FAST_ROAD_MAX, 9);
  });
});

describe("driving on a fast road", () => {
  it("reaches the higher top speed with the throttle held, and no more", () => {
    expect(cruise({ onRoad: true }, 6).speed).toBe(TOP_SPEED);
    expect(cruise({ onRoad: true, speed: 2 }, 6).speed).toBeCloseTo(90, 9);
    expect(cruise({ onRoad: true, speed: 1.4 }, 6).speed).toBeCloseTo(72, 9);
  });

  it("slows down to the ordinary top speed after leaving the fast road, without a jump", () => {
    const fast = cruise({ onRoad: true, speed: 2 }, 6);
    let car = fast;
    let last = car.speed;
    let steps = 0;
    while (car.speed > TOP_SPEED && steps < 600) {
      car = stepCar(car, THROTTLE, 1000 / 60, { onRoad: true });
      // Each step takes off a little, never the whole difference at once.
      expect(last - car.speed).toBeLessThanOrEqual(1.5);
      expect(car.speed).toBeLessThan(last);
      last = car.speed;
      steps += 1;
    }
    expect(car.speed).toBe(TOP_SPEED);
    expect(steps).toBeGreaterThan(10);
    // Held throttle keeps it there.
    expect(cruise({ onRoad: true }, 1, car).speed).toBe(TOP_SPEED);
  });

  it("is still held to the off-road cap the moment it leaves every road", () => {
    const fast = cruise({ onRoad: true, speed: 2 }, 6);
    expect(stepCar(fast, THROTTLE, 1000 / 60, { onRoad: false }).speed).toBe(OFF_ROAD_CAP);
  });
});

describe("the surface under the car", () => {
  const engine = new Engine();
  engine.loadMap(
    JSON.stringify({
      formatVersion: 1,
      nodes: [
        { id: "a", x: 0, y: 0 },
        { id: "b", x: 200, y: 0 },
        { id: "c", x: 0, y: 100 },
        { id: "d", x: 200, y: 100 },
        { id: "e", x: 0, y: 200 },
        { id: "f", x: 200, y: 200 },
      ],
      roads: [
        { id: "highway", fromNodeId: "a", toNodeId: "b", width: 16, kind: "main", speed: 2 },
        { id: "street", fromNodeId: "c", toNodeId: "d", width: 8, kind: "side" },
        { id: "path", fromNodeId: "e", toNodeId: "f", width: 4, kind: "footpath", speed: 0.5 },
      ],
      places: [],
      blockedAreas: [],
      props: [],
      style: { colors: {}, lineStyles: {} },
    }),
  );
  const map = engine.getMap()!;

  it("carries the speed of a fast road, and none for an ordinary or a slow one or off the road", () => {
    expect(roadSurface(map, { x: 100, y: 3 })).toEqual({ onRoad: true, speed: 2 });
    expect(roadSurface(map, { x: 100, y: 101 })).toEqual({ onRoad: true });
    expect(roadSurface(map, { x: 100, y: 200 })).toEqual({ onRoad: true });
    expect(roadSurface(map, { x: 100, y: 50 })).toEqual({ onRoad: false });
  });

  it("is the same from the index", () => {
    const index = makeSurfaceIndex(map);
    for (const point of [{ x: 100, y: 3 }, { x: 100, y: 101 }, { x: 100, y: 200 }, { x: 100, y: 50 }, { x: 10, y: 7.9 }]) {
      expect(roadSurfaceAt(index, point), JSON.stringify(point)).toEqual(roadSurface(map, point));
    }
  });
});
