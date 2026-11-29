import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { FixedStepper, MAX_FRAME_MS, STEP_MS } from "../src/driving/stepper.js";

describe("FixedStepper", () => {
  it("constants", () => {
    expect(STEP_MS).toBe(1000 / 60);
    expect(MAX_FRAME_MS).toBe(100);
  });

  it("one full step yields one step", () => {
    const s = new FixedStepper();
    expect(s.advance(1000 / 60)).toEqual([STEP_MS]);
  });

  it("keeps a remainder between frames", () => {
    const s = new FixedStepper();
    expect(s.advance(8)).toEqual([]);
    expect(s.carryMs).toBeCloseTo(8, 9);
    expect(s.advance(8.7)).toEqual([STEP_MS]);
  });

  it("clamps a 250 ms frame to 100 ms, giving 6 steps", () => {
    const s = new FixedStepper();
    expect(s.advance(250)).toHaveLength(6);
  });

  it("ignores negative, NaN and infinite frames", () => {
    const s = new FixedStepper();
    expect(s.advance(-5)).toEqual([]);
    expect(s.advance(Number.NaN)).toEqual([]);
    expect(s.advance(Number.POSITIVE_INFINITY)).toEqual([]);
    expect(s.carryMs).toBe(0);
  });

  it("reset clears the carry", () => {
    const s = new FixedStepper();
    s.advance(10);
    s.reset();
    expect(s.carryMs).toBe(0);
  });

  // Feature: city-run, Property 7: Stepper conserves time
  // **Validates: Requirements 2.11, 2.12**
  it("Property 7: steps plus carry equal the clamped frame time", () => {
    const frame = fc.oneof(
      fc.double({ min: -50, max: 400, noNaN: true }),
      fc.constantFrom(Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY),
    );
    fc.assert(
      fc.property(fc.array(frame, { maxLength: 200 }), (frames) => {
        const s = new FixedStepper();
        let stepSum = 0;
        let clampedSum = 0;
        for (const f of frames) {
          clampedSum += Number.isFinite(f) ? Math.min(Math.max(f, 0), MAX_FRAME_MS) : 0;
          for (const step of s.advance(f)) {
            expect(step).toBeLessThanOrEqual(1000 / 60);
            stepSum += step;
          }
          expect(s.carryMs).toBeGreaterThanOrEqual(0);
          expect(s.carryMs).toBeLessThan(STEP_MS);
        }
        expect(Math.abs(stepSum + s.carryMs - clampedSum)).toBeLessThan(1e-6);
      }),
    );
  });
});
