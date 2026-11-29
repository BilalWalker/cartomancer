import { describe, expect, it } from "vitest";
import fc from "fast-check";
import { NO_CONTROLS, type Controls } from "../src/input/controls";
import {
  OFF_ROAD_CAP,
  REVERSE_SPEED,
  TOP_SPEED,
  stepCar,
  type Car,
  type Surface,
} from "../src/driving/car";

const ROAD: Surface = { onRoad: true };
const at = (speed: number, headingDegrees = 0): Car => ({ x: 0, y: 0, headingDegrees, speed });
const GAS: Controls = { ...NO_CONTROLS, throttle: true };
const BRAKE: Controls = { ...NO_CONTROLS, brake: true };

describe("stepCar speed", () => {
  it("accelerates 40 per second from rest", () => {
    expect(stepCar(at(0), GAS, 1000, ROAD).speed).toBeCloseTo(40);
  });
  it("caps at top speed", () => {
    expect(stepCar(at(55), GAS, 1000, ROAD).speed).toBe(TOP_SPEED);
  });
  it("brakes at 120 per second", () => {
    expect(stepCar(at(30), BRAKE, 100, ROAD).speed).toBeCloseTo(18);
  });
  it("brake stops at zero, not below", () => {
    expect(stepCar(at(5), BRAKE, 1000, ROAD).speed).toBe(0);
  });
  it("brake at rest reverses, capped at -20", () => {
    expect(stepCar(at(0), BRAKE, 100, ROAD).speed).toBeCloseTo(-4);
    expect(stepCar(at(-19), BRAKE, 1000, ROAD).speed).toBe(-REVERSE_SPEED);
  });
  it("coasts toward zero by 20 per second from either sign", () => {
    expect(stepCar(at(30), NO_CONTROLS, 500, ROAD).speed).toBeCloseTo(20);
    expect(stepCar(at(-10), NO_CONTROLS, 250, ROAD).speed).toBeCloseTo(-5);
    expect(stepCar(at(3), NO_CONTROLS, 1000, ROAD).speed).toBe(0);
  });
  it("throttle while reversing brakes first", () => {
    expect(stepCar(at(-20), GAS, 100, ROAD).speed).toBeCloseTo(-8);
    // 0.1 s: braked to 0 after 1/6 s; a longer step then accelerates.
    expect(stepCar(at(-12), GAS, 200, ROAD).speed).toBeCloseTo(40 * 0.1);
  });
  it("moves along the heading", () => {
    const east = stepCar(at(50, 0), NO_CONTROLS, 0, ROAD);
    expect(east.x).toBe(0);
    const c = stepCar(at(40, 90), NO_CONTROLS, 100, ROAD);
    expect(c.x).toBeCloseTo(0, 6);
    expect(c.y).toBeCloseTo(38 * 0.1, 6);
    const r = stepCar(at(-20, 0), NO_CONTROLS, 100, ROAD);
    expect(r.x).toBeLessThan(0);
  });
  it("treats bad dt as zero", () => {
    for (const dt of [NaN, -5, Infinity]) {
      expect(stepCar(at(10), GAS, dt, ROAD)).toEqual(at(10));
    }
  });
});

describe("stepCar steering", () => {
  const RIGHT: Controls = { ...NO_CONTROLS, right: true };
  const LEFT: Controls = { ...NO_CONTROLS, left: true };
  const BOTH: Controls = { ...NO_CONTROLS, left: true, right: true };
  const FAST_RIGHT: Controls = { ...GAS, right: true };

  it("turns right 120 degrees in one second at full speed", () => {
    expect(stepCar(at(60, 10), FAST_RIGHT, 1000, ROAD).headingDegrees).toBeCloseTo(130);
  });
  it("turns half as fast at speed 7.5", () => {
    // 9.5 coasts to 7.5 over 100 ms; scale 0.5, so 120 * 0.5 * 0.1 = 6.
    expect(stepCar(at(9.5, 100), RIGHT, 100, ROAD).headingDegrees).toBeCloseTo(106);
  });
  it("left lowers the heading", () => {
    expect(stepCar(at(40, 180), { ...LEFT, throttle: true }, 100, ROAD).headingDegrees).toBeCloseTo(168);
  });
  it("keeps the heading in [0, 360)", () => {
    expect(stepCar(at(40, 5), LEFT, 100, ROAD).headingDegrees).toBeCloseTo(353);
    expect(stepCar(at(40, 355), RIGHT, 100, ROAD).headingDegrees).toBeCloseTo(7);
  });
  it("both keys cancel out", () => {
    expect(stepCar(at(40, 30), BOTH, 100, ROAD).headingDegrees).toBe(30);
  });
  it("does not turn at rest", () => {
    expect(stepCar(at(0, 30), RIGHT, 1000, ROAD).headingDegrees).toBe(30);
  });
  it("flips the steering when reversing", () => {
    expect(stepCar(at(-20, 180), RIGHT, 100, ROAD).headingDegrees).toBeCloseTo(168);
    expect(stepCar(at(-20, 180), LEFT, 100, ROAD).headingDegrees).toBeCloseTo(192);
  });
});

describe("stepCar off the road", () => {
  const OFF: Surface = { onRoad: false };

  it("caps throttle at 24 off-road", () => {
    expect(stepCar(at(20), GAS, 1000, OFF).speed).toBe(OFF_ROAD_CAP);
    expect(stepCar(at(0), GAS, 1000, OFF).speed).toBe(OFF_ROAD_CAP);
  });
  it("clamps a fast car to the cap in one step", () => {
    expect(stepCar(at(60), NO_CONTROLS, 100, OFF).speed).toBe(OFF_ROAD_CAP);
  });
  it("keeps reverse limited to -20", () => {
    expect(stepCar(at(-19), BRAKE, 1000, OFF).speed).toBe(-REVERSE_SPEED);
  });
  it("leaves slow speeds and on-road driving alone", () => {
    expect(stepCar(at(10), GAS, 100, OFF).speed).toBeCloseTo(14);
    expect(stepCar(at(20), GAS, 1000, ROAD).speed).toBe(TOP_SPEED);
  });

  // Feature: city-run, Property 4: Speed bounds
  // **Validates: Requirements 2.7**
  // Starting from any speed in [-20, 60], after every step taken off-road
  // the speed is within [-20, 24] and all values are finite.
  it("keeps speed within [-20, 24] after any off-road control sequence", () => {
    const step = fc.record({
      throttle: fc.boolean(),
      brake: fc.boolean(),
      left: fc.boolean(),
      right: fc.boolean(),
      dt: fc.integer({ min: 0, max: 100 }),
    });
    fc.assert(
      fc.property(
        fc.double({ min: -REVERSE_SPEED, max: TOP_SPEED, noNaN: true }),
        fc.array(step, { maxLength: 200 }),
        (start, steps) => {
          let car = at(start);
          for (const s of steps) {
            car = stepCar(car, s, s.dt, OFF);
            if (![car.x, car.y, car.headingDegrees, car.speed].every(Number.isFinite)) return false;
            if (car.speed < -REVERSE_SPEED || car.speed > OFF_ROAD_CAP) return false;
          }
          return true;
        },
      ),
    );
  });
});

describe("stepCar properties", () => {
  // Feature: city-run, Property 5: No turn at rest
  // **Validates: Requirements 2.5, 2.6**
  it("leaves the heading unchanged at speed 0 and keeps values finite", () => {
    fc.assert(
      fc.property(
        fc.boolean(),
        fc.boolean(),
        fc.double({ min: 0, max: 360, noNaN: true, maxExcluded: true }),
        fc.integer({ min: 0, max: 100 }),
        (left, right, heading, dt) => {
          const next = stepCar(at(0, heading), { ...NO_CONTROLS, left, right }, dt, ROAD);
          return (
            next.headingDegrees === heading &&
            next.speed === 0 &&
            [next.x, next.y, next.headingDegrees].every(Number.isFinite)
          );
        },
      ),
    );
  });

  // Feature: city-run, Property 3: Car values stay finite
  // Feature: city-run, Property 4: Speed bounds
  // **Validates: Requirements 2.1, 2.3, 2.9**
  it("keeps values finite and speed within [-20, 60]", () => {
    const step = fc.record({
      throttle: fc.boolean(),
      brake: fc.boolean(),
      left: fc.boolean(),
      right: fc.boolean(),
      dt: fc.integer({ min: 0, max: 100 }),
    });
    fc.assert(
      fc.property(fc.array(step, { maxLength: 200 }), (steps) => {
        let car = at(0);
        for (const s of steps) {
          car = stepCar(car, s, s.dt, ROAD);
          if (![car.x, car.y, car.headingDegrees, car.speed].every(Number.isFinite)) return false;
          if (car.speed < -REVERSE_SPEED || car.speed > TOP_SPEED) return false;
        }
        return true;
      }),
    );
  });
});
