import fc from "fast-check";
import { describe, it } from "vitest";
import type { PlaceData } from "@kit/index.js";
import { pickNextPlace } from "../src/core/next-place.js";

// Feature: landing-page, Property 1: Next destination differs and is reachable
// **Validates: Requirements 2.5, 18.2**
describe("pickNextPlace property", () => {
  it("returns a reachable place that differs from the one just reached", () => {
    const scenario = fc
      .record({
        count: fc.integer({ min: 2, max: 12 }),
        reachableMask: fc.array(fc.boolean(), { minLength: 12, maxLength: 12 }),
        currentIndex: fc.nat(),
        rngValue: fc.double({ min: 0, max: 1, maxExcluded: true, noNaN: true }),
      })
      .map(({ count, reachableMask, currentIndex, rngValue }) => {
        const places: PlaceData[] = Array.from({ length: count }, (_, i) => ({
          id: `p${i}`,
          name: `P${i}`,
          category: "place",
          x: i,
          y: 0,
        }));
        const current = places[currentIndex % count]!.id;
        const reachable = new Set(places.filter((_, i) => reachableMask[i]).map((p) => p.id));
        return { places, current, reachable, rngValue };
      })
      .filter(({ places, current, reachable }) =>
        places.some((p) => p.id !== current && reachable.has(p.id)),
      );

    fc.assert(
      fc.property(scenario, ({ places, current, reachable, rngValue }) => {
        const result = pickNextPlace({
          places,
          currentPlaceId: current,
          canReach: (p) => reachable.has(p.id),
          rng: () => rngValue,
        });
        return result !== undefined && result.id !== current && reachable.has(result.id);
      }),
      { numRuns: 100 },
    );
  });
});
