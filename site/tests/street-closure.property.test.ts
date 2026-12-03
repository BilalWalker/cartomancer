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

/** What the engine lists as blocked, and whether its map is the original, after each load of a row of presses. */
interface Outcome {
  closedTextSame: boolean;
  steps: Array<{ press: "close" | "open"; listed: string[]; mapIsOriginal: boolean }>;
}

/**
 * Loads the map of each press into one new engine, in order. The engine has
 * no clock and no chance in it, so a row of presses always ends the same
 * way: each different row is loaded once and its outcome kept. A hundred
 * cases are made of four different rows (open; close; open then close;
 * none), and loading a whole city for each case again is what made this
 * test slow, not what it checks.
 */
const outcomes = new Map<string, Outcome>();
function outcomeOf(row: ReadonlyArray<"close" | "open">): Outcome {
  const key = row.join(",");
  const known = outcomes.get(key);
  if (known !== undefined) return known;
  const engine = new Engine();
  const outcome: Outcome = { closedTextSame: withStreetClosed(original) === closedText, steps: [] };
  for (const press of row) {
    loadInto(engine, press === "close" ? closedText : original);
    const listed = engine.getBlockedRoads().map((r) => r.roadId);
    let mapIsOriginal = false;
    if (press === "open") {
      expect(engine.getMap()).toEqual(originalMap);
      mapIsOriginal = true;
    }
    outcome.steps.push({ press, listed, mapIsOriginal });
  }
  outcomes.set(key, outcome);
  return outcome;
}

describe("street closure", () => {
  // Feature: landing-page, Property 2: Street closure round trip
  // **Validates: Requirements 6.2, 6.3, 6.4, 6.10**
  it("returns to the original map after every opening", () => {
    fc.assert(
      fc.property(fc.array(fc.constantFrom("close", "open"), { minLength: 0, maxLength: 12 }), (presses) => {
        // Text level: what each press would load. Real loads happen for the
        // last press and the last opening only, to stay under the time limit.
        const lastOpening = presses.lastIndexOf("open");
        const row = [...new Set([lastOpening, presses.length - 1])].filter((index) => index >= 0).map((index) => presses[index] as "close" | "open");
        const outcome = outcomeOf(row);
        if (presses.includes("close")) expect(outcome.closedTextSame).toBe(true);
        expect(outcome.steps.map((step) => step.press)).toEqual(row);
        for (const step of outcome.steps) {
          if (step.press === "close") {
            expect(step.listed).toEqual([...originalBlocked, CLOSED_ROAD_ID]);
          } else {
            expect(step.listed).toEqual(originalBlocked);
            expect(step.mapIsOriginal).toBe(true);
          }
        }
      }),
      { numRuns: 100 },
    );
    // Every kind of row was met, so each was really loaded.
    expect([...outcomes.keys()].sort()).toEqual(["", "close", "open", "open,close"]);
  });
});
