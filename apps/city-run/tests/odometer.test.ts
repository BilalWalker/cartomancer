import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { Odometer } from "../src/driving/odometer.js";

describe("Odometer", () => {
  it("starts at zero", () => {
    expect(new Odometer().distance).toBe(0);
  });

  it("a 3-4-5 move adds 5", () => {
    const o = new Odometer();
    o.add({ x: 0, y: 0 }, { x: 3, y: 4 });
    expect(o.distance).toBe(5);
    o.add({ x: 3, y: 4 }, { x: 0, y: 0 });
    expect(o.distance).toBe(10);
  });

  it("reset clears the distance", () => {
    const o = new Odometer();
    o.add({ x: 0, y: 0 }, { x: 3, y: 4 });
    o.reset();
    expect(o.distance).toBe(0);
  });

  it("ignores non-finite moves", () => {
    const o = new Odometer();
    o.add({ x: 0, y: 0 }, { x: Number.NaN, y: 1 });
    o.add({ x: 0, y: 0 }, { x: Number.POSITIVE_INFINITY, y: 1 });
    o.add({ x: Number.NaN, y: 0 }, { x: 1, y: 1 });
    expect(o.distance).toBe(0);
    o.add({ x: 0, y: 0 }, { x: 1, y: 0 });
    expect(o.distance).toBe(1);
  });

  // Feature: city-run, Property 8: Odometer
  // **Validates: Requirements 2.13**
  it("Property 8: distance equals the sum of the step displacements", () => {
    const coord = fc.double({ min: -10000, max: 10000, noNaN: true });
    const point = fc.record({ x: coord, y: coord });
    fc.assert(
      fc.property(fc.array(point, { maxLength: 200 }), (points) => {
        const o = new Odometer();
        let expected = 0;
        let previous = 0;
        for (let i = 1; i < points.length; i += 1) {
          const a = points[i - 1]!;
          const b = points[i]!;
          expected += Math.sqrt((b.x - a.x) ** 2 + (b.y - a.y) ** 2);
          o.add(a, b);
          expect(o.distance).toBeGreaterThanOrEqual(0);
          expect(o.distance).toBeGreaterThanOrEqual(previous);
          previous = o.distance;
        }
        expect(Math.abs(o.distance - expected)).toBeLessThan(1e-6 * (1 + expected));
      }),
    );
  });
});
