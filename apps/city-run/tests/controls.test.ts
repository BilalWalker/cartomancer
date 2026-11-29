import { describe, expect, it } from "vitest";
import * as fc from "fast-check";
import { NO_CONTROLS, mergeControls, type Controls } from "../src/input/controls.js";

const controlsArb: fc.Arbitrary<Controls> = fc.record({
  throttle: fc.boolean(),
  brake: fc.boolean(),
  left: fc.boolean(),
  right: fc.boolean(),
});

const FIELDS = ["throttle", "brake", "left", "right"] as const;

describe("controls", () => {
  // Feature: city-run, Property 12: Controls merge
  // **Validates: Requirements 3.6**
  it("a merged field is on exactly when one source has it on", () => {
    fc.assert(
      fc.property(fc.array(controlsArb, { maxLength: 6 }), (sources) => {
        const merged = mergeControls(...sources);
        for (const f of FIELDS) {
          expect(merged[f]).toBe(sources.some((s) => s[f]));
        }
      }),
    );
  });

  it("merging nothing gives all off", () => {
    expect(mergeControls()).toEqual(NO_CONTROLS);
  });

  it("NO_CONTROLS is frozen and all false", () => {
    expect(Object.isFrozen(NO_CONTROLS)).toBe(true);
    expect(Object.values(NO_CONTROLS).every((v) => v === false)).toBe(true);
  });

  it("keyboard left and touch throttle combine", () => {
    const keys = { ...NO_CONTROLS, left: true };
    const touch = { ...NO_CONTROLS, throttle: true };
    expect(mergeControls(keys, touch)).toEqual({
      throttle: true,
      brake: false,
      left: true,
      right: false,
    });
  });

  it("does not change its inputs", () => {
    const a = { ...NO_CONTROLS, right: true };
    mergeControls(a, NO_CONTROLS);
    expect(a).toEqual({ throttle: false, brake: false, left: false, right: true });
  });
});
