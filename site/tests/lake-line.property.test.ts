import { readFileSync } from "node:fs";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { Engine } from "@kit/index.js";
import { lakeLine, pointInPolygon } from "../src/core/lake-line.js";
import { noWay } from "../../apps/city-run/src/voice.js";

const text = readFileSync(new URL("../../apps/city-run/maps/city.map.json", import.meta.url), "utf8");
const engine = new Engine();
engine.loadMap(text);
const polygon = engine.getMap()!.blockedAreas.find((a) => a.id === "lake")!.polygon;
const xs = polygon.map((p) => p.x);
const ys = polygon.map((p) => p.y);
const [minX, maxX] = [Math.min(...xs), Math.max(...xs)];
const [minY, maxY] = [Math.min(...ys), Math.max(...ys)];

describe("lake line property", () => {
  // Feature: landing-page, Property 6: Lake click always gives the lake line
  // **Validates: Requirements 4.6, 12.2, 18.2**
  it("returns the lake line for every point inside the lake polygon", () => {
    const inside = fc
      .record({ x: fc.double({ min: minX, max: maxX, noNaN: true }), y: fc.double({ min: minY, max: maxY, noNaN: true }) })
      .filter((p) => pointInPolygon(p, polygon));
    fc.assert(
      fc.property(inside, fc.string(), (p, message) => {
        expect(lakeLine(engine, p, message)).toBe(noWay("lake", message));
      }),
      { numRuns: 100 },
    );
  });

  it("returns no lake line outside the polygon's bounding box", () => {
    const outside = fc.oneof(
      fc.record({ x: fc.double({ min: maxX + 1, max: maxX + 5000, noNaN: true }), y: fc.double({ min: -5000, max: 5000, noNaN: true }) }),
      fc.record({ x: fc.double({ min: -5000, max: minX - 1, noNaN: true }), y: fc.double({ min: -5000, max: 5000, noNaN: true }) }),
    );
    fc.assert(
      fc.property(outside, (p) => {
        expect(lakeLine(engine, p, "m")).toBeUndefined();
      }),
      { numRuns: 100 },
    );
  });
});
