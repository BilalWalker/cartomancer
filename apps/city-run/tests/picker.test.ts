// Feature: city-run, Property 9: Picker
// **Validates: Requirements 4.2, 4.3**
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import type { PlaceData } from "@kit/index.js";

import { DEFAULT_MIN_DISTANCE, pickDestination } from "../src/run/picker.js";
import { createRng } from "../src/run/rng.js";

const placesArb = fc
  .array(
    fc.record({
      x: fc.integer({ min: -1000, max: 1000 }),
      y: fc.integer({ min: -1000, max: 1000 }),
    }),
    { maxLength: 15 },
  )
  .map((list): PlaceData[] =>
    list.map((p, i) => ({ id: `p${i}`, name: `Place ${i}`, category: "shop", ...p })),
  );

const carArb = fc.record({
  x: fc.integer({ min: -1000, max: 1000 }),
  y: fc.integer({ min: -1000, max: 1000 }),
});

const dist = (a: { x: number; y: number }, b: { x: number; y: number }): number =>
  Math.hypot(a.x - b.x, a.y - b.y);

describe("Feature: city-run, Property 9: Picker", () => {
  it("never returns the previous place and keeps the minimum distance", () => {
    fc.assert(
      fc.property(
        placesArb,
        carArb,
        fc.nat({ max: 20 }),
        fc.integer(),
        fc.integer({ min: 0, max: 600 }),
        (places, car, prevIndex, seed, minDistance) => {
          const previousId = `p${prevIndex}`;
          const result = pickDestination(
            { places, car, previousId, rng: createRng(seed), minDistance },
            () => true,
          );
          if (result) {
            expect(result.id).not.toBe(previousId);
            expect(dist(result, car)).toBeGreaterThanOrEqual(minDistance);
          }
        },
      ),
    );
  });

  it("uses 200 as the default minimum distance", () => {
    expect(DEFAULT_MIN_DISTANCE).toBe(200);
    fc.assert(
      fc.property(placesArb, carArb, fc.integer(), (places, car, seed) => {
        const result = pickDestination({ places, car, rng: createRng(seed) }, () => true);
        if (result) expect(dist(result, car)).toBeGreaterThanOrEqual(200);
      }),
    );
  });

  it("honours canReach and finds a reachable candidate when one exists", () => {
    fc.assert(
      fc.property(
        placesArb,
        carArb,
        fc.integer(),
        fc.array(fc.boolean(), { minLength: 15, maxLength: 15 }),
        (places, car, seed, flags) => {
          const reachable = (p: PlaceData): boolean => flags[Number(p.id.slice(1))] === true;
          const result = pickDestination({ places, car, rng: createRng(seed) }, reachable);
          const anyReachable = places.some(
            (p) => dist(p, car) >= DEFAULT_MIN_DISTANCE && reachable(p),
          );
          if (result) expect(reachable(result)).toBe(true);
          expect(result !== undefined).toBe(anyReachable);
        },
      ),
    );
  });

  it("gives the same pick for the same seed", () => {
    fc.assert(
      fc.property(placesArb, carArb, fc.integer(), (places, car, seed) => {
        const a = pickDestination({ places, car, rng: createRng(seed) }, () => true);
        const b = pickDestination({ places, car, rng: createRng(seed) }, () => true);
        expect(a).toEqual(b);
      }),
    );
  });

  it("calls canReach once per candidate at most and never after a success", () => {
    fc.assert(
      fc.property(placesArb, carArb, fc.integer(), fc.integer({ min: 1, max: 5 }), (places, car, seed, successOn) => {
        const seen: string[] = [];
        const result = pickDestination({ places, car, rng: createRng(seed) }, (p) => {
          seen.push(p.id);
          return seen.length === successOn;
        });
        expect(new Set(seen).size).toBe(seen.length);
        if (result) {
          expect(seen.length).toBe(successOn);
          expect(seen[seen.length - 1]).toBe(result.id);
        }
      }),
    );
  });

  it("returns undefined when no place is reachable", () => {
    const places: PlaceData[] = [
      { id: "a", name: "A", category: "shop", x: 500, y: 0 },
      { id: "b", name: "B", category: "shop", x: 0, y: 500 },
    ];
    const result = pickDestination(
      { places, car: { x: 0, y: 0 }, rng: createRng(1) },
      () => false,
    );
    expect(result).toBeUndefined();
  });

  it("returns undefined when every place is nearer than the minimum distance", () => {
    const places: PlaceData[] = [
      { id: "a", name: "A", category: "shop", x: 50, y: 0 },
      { id: "b", name: "B", category: "shop", x: 0, y: 199 },
    ];
    let calls = 0;
    const result = pickDestination({ places, car: { x: 0, y: 0 }, rng: createRng(1) }, () => {
      calls++;
      return true;
    });
    expect(result).toBeUndefined();
    expect(calls).toBe(0);
  });
});
