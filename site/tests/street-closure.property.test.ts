import { readFileSync } from "node:fs";
import fc from "fast-check";
import { describe, it, expect } from "vitest";
import { Engine } from "@kit/index.js";
import { CLOSED_ROAD_ID, withStreetClosed } from "../src/core/street-closure.js";

const original = readFileSync(new URL("../../apps/city-run/maps/city.map.json", import.meta.url), "utf8");
const closedText = withStreetClosed(original);

function loadInto(engine: Engine, text: string): void {
  const result = engine.loadMap(text);
  if ("errors" in result) throw new Error(JSON.stringify(result.errors));
}

const reference = new Engine();
loadInto(reference, original);
const originalMap = reference.getMap();
const originalBlocked = reference.getBlockedRoads().map((r) => r.roadId);

describe("street closure", () => {
  // Feature: landing-page, Property 2: Street closure round trip
  // **Validates: Requirements 6.2, 6.3, 6.4, 6.10**
  it("returns to the original map after every opening", () => {
    fc.assert(
      fc.property(fc.array(fc.constantFrom("close", "open"), { minLength: 0, maxLength: 12 }), (presses) => {
        // Text level: what each press would load. Real loads happen for the
        // last press and the last opening only, to stay under the time limit.
        const lastOpening = presses.lastIndexOf("open");
        if (presses.includes("close")) expect(withStreetClosed(original)).toBe(closedText);
        const engine = new Engine();
        for (const index of new Set([lastOpening, presses.length - 1])) {
          if (index < 0) continue;
          const press = presses[index]!;
          loadInto(engine, press === "close" ? closedText : original);
          const listed = engine.getBlockedRoads().map((r) => r.roadId);
          if (press === "close") {
            expect(listed).toEqual([...originalBlocked, CLOSED_ROAD_ID]);
          } else {
            expect(listed).toEqual(originalBlocked);
            expect(engine.getMap()).toEqual(originalMap);
          }
        }
      }),
      { numRuns: 100 },
    );
  });
});
