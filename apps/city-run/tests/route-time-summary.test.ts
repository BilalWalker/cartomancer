import fc from "fast-check";
import { describe, expect, it } from "vitest";

import { summarise } from "../scripts/route-time-summary";

describe("summarise", () => {
  it("takes the middle sample for an odd count", () => {
    const s = summarise([5, 1, 3]);
    expect(s).toEqual({ count: 3, medianMs: 3, p95Ms: 5, maxMs: 5, meanMs: 3, minMs: 1 });
  });

  it("averages the two middle samples for an even count", () => {
    expect(summarise([4, 1, 3, 2]).medianMs).toBe(2.5);
  });

  it("picks sorted[floor(0.95 * n)] as p95 on 20 samples", () => {
    const samples = Array.from({ length: 20 }, (_, i) => 20 - i);
    expect(summarise(samples).p95Ms).toBe(20);
  });

  it("gives zeros for empty input", () => {
    expect(summarise([])).toEqual({ count: 0, medianMs: 0, p95Ms: 0, maxMs: 0, meanMs: 0, minMs: 0 });
  });

  it("ignores non-finite samples", () => {
    const s = summarise([1, Number.NaN, 3, Infinity, -Infinity]);
    expect(s.count).toBe(2);
    expect(s.medianMs).toBe(2);
  });
});

describe("summarise properties", () => {
  const finite = fc.double({ min: 0, max: 1e6, noNaN: true });

  it("orders min <= median <= p95 <= max with the mean inside, and does not mutate", () => {
    fc.assert(
      fc.property(fc.array(finite, { minLength: 1, maxLength: 300 }), (samples) => {
        const copy = samples.slice();
        const s = summarise(samples);
        expect(samples).toEqual(copy);
        expect(s.count).toBe(samples.length);
        expect(s.minMs).toBeLessThanOrEqual(s.medianMs);
        expect(s.medianMs).toBeLessThanOrEqual(s.p95Ms);
        expect(s.p95Ms).toBeLessThanOrEqual(s.maxMs);
        expect(s.meanMs).toBeGreaterThanOrEqual(s.minMs);
        expect(s.meanMs).toBeLessThanOrEqual(s.maxMs);
      }),
      { numRuns: 200 },
    );
  });
});
