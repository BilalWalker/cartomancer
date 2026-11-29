// Feature: city-run, Property 11: Score monotone and bounded
// **Validates: Requirements 4.8, 4.9**
import fc from "fast-check";
import { describe, expect, it } from "vitest";

import { PAR_SPEED, parMs, score } from "../src/run/score.js";

describe("parMs", () => {
  it("is route length over par speed, in milliseconds", () => {
    expect(PAR_SPEED).toBe(40);
    expect(parMs(400)).toBe(10000);
  });

  it("is 0 for a negative or non-finite length", () => {
    expect(parMs(-1)).toBe(0);
    expect(parMs(Number.NaN)).toBe(0);
    expect(parMs(Infinity)).toBe(0);
  });
});

describe("score examples", () => {
  it("par exactly met scores 1000", () => {
    expect(score(10000, 10000)).toBe(1000);
  });
  it("twice par scores 500", () => {
    expect(score(20000, 10000)).toBe(500);
  });
  it("elapsed 0 is safe and capped at 1000", () => {
    expect(score(0, 10000)).toBe(1000);
  });
  it("zero par scores 0", () => {
    expect(score(5000, 0)).toBe(0);
  });
  it("non-finite inputs and negative par score 0", () => {
    expect(score(Number.NaN, 1000)).toBe(0);
    expect(score(1000, Infinity)).toBe(0);
    expect(score(1000, -5)).toBe(0);
  });
});

describe("Property 11: Score monotone and bounded", () => {
  const time = fc.double({ min: 0, max: 1e7, noNaN: true });
  const par = fc.double({ min: 0, max: 1e7, noNaN: true });

  it("a shorter time never scores lower", () => {
    fc.assert(
      fc.property(time, time, par, (a, b, p) => {
        const [fast, slow] = a <= b ? [a, b] : [b, a];
        expect(score(fast, p)).toBeGreaterThanOrEqual(score(slow, p));
      }),
    );
  });

  it("is always a whole number from 0 to 1000", () => {
    fc.assert(
      fc.property(fc.double(), fc.double(), (t, p) => {
        const s = score(t, p);
        expect(Number.isInteger(s)).toBe(true);
        expect(s).toBeGreaterThanOrEqual(0);
        expect(s).toBeLessThanOrEqual(1000);
      }),
    );
  });

  it("elapsed 0 does not throw or give NaN", () => {
    fc.assert(
      fc.property(par, (p) => {
        expect(Number.isNaN(score(0, p))).toBe(false);
      }),
    );
  });
});
