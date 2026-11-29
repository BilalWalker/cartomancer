import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { createRng, shuffled } from "../src/run/rng";

function take(seed: number, count: number): number[] {
  const rng = createRng(seed);
  return Array.from({ length: count }, () => rng());
}

describe("createRng", () => {
  it("gives the same first 100 values for the same seed", () => {
    expect(take(42, 100)).toEqual(take(42, 100));
  });

  it("gives different sequences for different seeds", () => {
    expect(take(1, 20)).not.toEqual(take(2, 20));
  });

  it("keeps every value in [0, 1)", () => {
    fc.assert(
      fc.property(fc.integer(), (seed) => {
        return take(seed, 50).every((v) => v >= 0 && v < 1);
      }),
    );
  });

  it("pins the mulberry32 algorithm with a known first value for seed 1", () => {
    // Pinned from the implementation: a change to the algorithm changes this value.
    expect(createRng(1)()).toBe(0.6270739405881613);
  });
});

describe("shuffled", () => {
  it("keeps the same items", () => {
    fc.assert(
      fc.property(fc.array(fc.integer()), fc.integer(), (items, seed) => {
        const out = shuffled(items, createRng(seed));
        expect([...out].sort((a, b) => a - b)).toEqual([...items].sort((a, b) => a - b));
      }),
    );
  });

  it("does not change its input", () => {
    const items = [1, 2, 3, 4, 5, 6];
    const copy = items.slice();
    const out = shuffled(items, createRng(7));
    expect(items).toEqual(copy);
    expect(out).not.toBe(items);
  });

  it("gives the same order for the same seed", () => {
    fc.assert(
      fc.property(fc.array(fc.integer()), fc.integer(), (items, seed) => {
        expect(shuffled(items, createRng(seed))).toEqual(shuffled(items, createRng(seed)));
      }),
    );
  });
});
