import fc from "fast-check";
import { describe, expect, it } from "vitest";

import {
  buildBuildings,
  ENVELOPE,
  partRect,
  SHAPE_FAMILIES,
  type BuildingPart,
  type BuildingSite,
  type ShapeFamily,
} from "../src/building-generator";
import { GRID_COLUMNS, GRID_ROWS, MARGIN_Y, SPACING } from "../src/city-layout";

const SITES: BuildingSite[] = [];
for (let row = 0; row < GRID_ROWS - 1; row += 1) {
  for (let col = 0; col < GRID_COLUMNS - 1; col += 1) {
    SITES.push({
      id: `bld-${col}-${row}`,
      cx: col * SPACING + SPACING / 2,
      cy: MARGIN_Y + row * SPACING + SPACING / 2,
      rotationDegrees: (col + row) % 2 === 0 ? 0 : 90,
    });
  }
}

const P1_SITES = SITES.slice(0, 2 * (GRID_COLUMNS - 1));
const seedArb = fc.integer({ min: 0, max: 99 });
const RUNS = { numRuns: 100 };

function overlap(a: BuildingPart, b: BuildingPart): { w: number; h: number } {
  const r = partRect(a);
  const s = partRect(b);
  return {
    w: Math.min(r.maxX, s.maxX) - Math.max(r.minX, s.minX),
    h: Math.min(r.maxY, s.maxY) - Math.max(r.minY, s.minY),
  };
}

function touching(a: BuildingPart, b: BuildingPart): boolean {
  const { w, h } = overlap(a, b);
  return w >= 0 && h >= 0 && !(w > 0 && h > 0);
}

function connected(parts: readonly BuildingPart[]): boolean {
  const seen = new Set<number>([0]);
  const stack = [0];
  while (stack.length > 0) {
    const i = stack.pop() as number;
    parts.forEach((p, j) => {
      if (!seen.has(j) && touching(parts[i] as BuildingPart, p)) {
        seen.add(j);
        stack.push(j);
      }
    });
  }
  return seen.size === parts.length;
}

describe("building generator properties", () => {
  it("Property 1: composite buildings are 2-4 touching, unequal-height, in-bounds blocks", () => {
    // Validates: Requirements 1.1, 1.6, 1.10, 1.11
    fc.assert(
      fc.property(seedArb, (seed) => {
        const half = ENVELOPE / 2;
        // Two rows of blocks (24 sites) through the same generator: the
        // buildings are drawn site by site, so this shows the same as the whole town.
        for (const building of buildBuildings(P1_SITES, seed)) {
          const site = P1_SITES.find((s) => s.id === building.id) as BuildingSite;
          for (const part of building.parts) {
            const r = partRect(part);
            expect(r.minX).toBeGreaterThanOrEqual(site.cx - half);
            expect(r.maxX).toBeLessThanOrEqual(site.cx + half);
            expect(r.minY).toBeGreaterThanOrEqual(site.cy - half);
            expect(r.maxY).toBeLessThanOrEqual(site.cy + half);
            expect(part.blockHeight).toBeGreaterThanOrEqual(3);
            expect(part.blockHeight).toBeLessThanOrEqual(40);
          }
          if (building.family === undefined) {
            expect(building.parts.length).toBe(1);
            continue;
          }
          const parts = building.parts;
          expect(parts.length).toBeGreaterThanOrEqual(2);
          expect(parts.length).toBeLessThanOrEqual(4);
          expect(new Set(parts.map((p) => p.blockHeight)).size).toBeGreaterThan(1);
          for (let i = 0; i < parts.length; i += 1) {
            for (let j = i + 1; j < parts.length; j += 1) {
              const { w, h } = overlap(parts[i] as BuildingPart, parts[j] as BuildingPart);
              expect(w > 0 && h > 0).toBe(false);
            }
          }
          expect(connected(parts)).toBe(true);
        }
      }),
      RUNS,
    );
  });

  it("Property 2: every shape family appears across the seed range", () => {
    // Validates: Requirement 1.2
    const present = new Set<ShapeFamily>();
    for (let seed = 0; seed < 100; seed += 1) {
      for (const b of buildBuildings(SITES, seed)) if (b.family !== undefined) present.add(b.family);
    }
    fc.assert(
      fc.property(fc.constantFrom(...SHAPE_FAMILIES), (family) => {
        expect(present.has(family)).toBe(true);
      }),
      RUNS,
    );
  });

  it("Property 3: the simple-building share stays between 25 and 40 percent", () => {
    // Validates: Requirement 1.3
    fc.assert(
      fc.property(seedArb, (seed) => {
        const buildings = buildBuildings(SITES, seed);
        const share = buildings.filter((b) => b.parts.length === 1).length / buildings.length;
        expect(share).toBeGreaterThanOrEqual(0.25);
        expect(share).toBeLessThanOrEqual(0.4);
      }),
      RUNS,
    );
  });

  it("Property 4: the same seed gives the same output and different seeds differ", () => {
    // Validates: Requirements 1.4, 1.5
    fc.assert(
      fc.property(seedArb, seedArb, (a, b) => {
        const first = JSON.stringify(buildBuildings(SITES, a));
        expect(JSON.stringify(buildBuildings(SITES, a))).toBe(first);
        if (a !== b) expect(JSON.stringify(buildBuildings(SITES, b))).not.toBe(first);
      }),
      RUNS,
    );
  });

  it("Property 5: block ids trace back to their building", () => {
    // Validates: Requirement 1.8
    fc.assert(
      fc.property(seedArb, (seed) => {
        const buildings = buildBuildings(SITES, seed);
        const all = new Set<string>();
        for (const building of buildings) {
          building.parts.forEach((part, index) => {
            expect(part.id).toBe(`${building.id}-${index}`);
            expect(all.has(part.id)).toBe(false);
            all.add(part.id);
          });
        }
      }),
      RUNS,
    );
  });
});
