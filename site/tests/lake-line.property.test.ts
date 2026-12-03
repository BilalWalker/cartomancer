import { readFileSync } from "node:fs";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { Engine } from "@kit/index.js";
import { lakeLine, pointInPolygon } from "../src/core/lake-line.js";
import { noWay } from "../../apps/city-run/src/voice.js";

const text = readFileSync(new URL("../../apps/city-run/maps/city.map.json", import.meta.url), "utf8");
const loaded = new Engine();
loaded.loadMap(text);
// The engine hands out a fresh copy of the whole city on every `getMap`,
// which costs more than the check itself. The copy is taken once and the
// lake line reads that same map for every point.
const cityMap = loaded.getMap()!;
const engine = { getMap: () => cityMap };
const polygon = cityMap.blockedAreas.find((a) => a.id === "lake")!.polygon;
const xs = polygon.map((p) => p.x);
const ys = polygon.map((p) => p.y);
const [minX, maxX] = [Math.min(...xs), Math.max(...xs)];
const [minY, maxY] = [Math.min(...ys), Math.max(...ys)];

describe("lake line property", () => {
  it("reads the lake from the engine itself in the same way", () => {
    const inside = polygon.reduce((sum, p) => ({ x: sum.x + p.x / polygon.length, y: sum.y + p.y / polygon.length }), { x: 0, y: 0 });
    expect(pointInPolygon(inside, polygon)).toBe(true);
    expect(lakeLine(loaded, inside, "m")).toBe(lakeLine(engine, inside, "m"));
    expect(lakeLine(loaded, { x: maxX + 10, y: 0 }, "m")).toBeUndefined();
  });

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
