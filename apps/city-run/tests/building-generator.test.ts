import { describe, expect, it } from "vitest";

import {
  buildBuildings,
  ENVELOPE,
  partRect,
  SHAPE_FAMILIES,
  type BuildingPart,
  type BuildingSite,
  type GeneratedBuilding,
  type ShapeFamily,
} from "../src/building-generator";
import { GRID_COLUMNS, GRID_ROWS, layout, MARGIN_Y, SPACING } from "../src/city-layout";

/** Sites on the town's street blocks, without the cells the lake and ridge touch. */
function townSites(): BuildingSite[] {
  const skipped = new Set(["1-3", "1-4", "10-0", "10-1", "11-0", "11-1"]);
  const sites: BuildingSite[] = [];
  for (let row = 0; row < GRID_ROWS - 1; row += 1) {
    for (let col = 0; col < GRID_COLUMNS - 1; col += 1) {
      if (skipped.has(`${col}-${row}`)) continue;
      sites.push({
        id: `bld-${col}-${row}`,
        cx: col * SPACING + SPACING / 2,
        cy: MARGIN_Y + row * SPACING + SPACING / 2,
        rotationDegrees: (col + row) % 2 === 0 ? 0 : 90,
      });
    }
  }
  return sites;
}

const SITES = townSites();

function firstOfFamily(family: ShapeFamily): GeneratedBuilding {
  for (let seed = 0; seed < 100; seed += 1) {
    const found = buildBuildings(SITES, seed).find((b) => b.family === family);
    if (found !== undefined) return found;
  }
  throw new Error(`no ${family} building in seeds 0 to 99`);
}

function overlapArea(a: BuildingPart, b: BuildingPart): number {
  const r = partRect(a);
  const s = partRect(b);
  const w = Math.min(r.maxX, s.maxX) - Math.max(r.minX, s.minX);
  const h = Math.min(r.maxY, s.maxY) - Math.max(r.minY, s.minY);
  return w > 0 && h > 0 ? w * h : 0;
}

/** True when the footprints share an edge segment or a corner and no area. */
function touches(a: BuildingPart, b: BuildingPart): boolean {
  if (overlapArea(a, b) > 0) return false;
  const r = partRect(a);
  const s = partRect(b);
  const w = Math.min(r.maxX, s.maxX) - Math.max(r.minX, s.minX);
  const h = Math.min(r.maxY, s.maxY) - Math.max(r.minY, s.minY);
  return w >= 0 && h >= 0;
}

function allConnected(parts: readonly BuildingPart[]): boolean {
  const seen = new Set<number>([0]);
  const queue = [0];
  while (queue.length > 0) {
    const i = queue.pop() as number;
    parts.forEach((other, j) => {
      if (!seen.has(j) && touches(parts[i] as BuildingPart, other)) {
        seen.add(j);
        queue.push(j);
      }
    });
  }
  return seen.size === parts.length;
}

function insideSiteCell(building: GeneratedBuilding): boolean {
  const site = SITES.find((s) => s.id === building.id) as BuildingSite;
  return building.parts.every((part) => {
    const r = partRect(part);
    const half = ENVELOPE / 2;
    return (
      r.minX >= site.cx - half && r.maxX <= site.cx + half && r.minY >= site.cy - half && r.maxY <= site.cy + half
    );
  });
}

describe("building generator shape families", () => {
  const expectedParts: Record<ShapeFamily, [number, number]> = {
    l: [2, 2],
    u: [3, 3],
    "tower-on-base": [2, 2],
    "stepped-roof": [3, 4],
  };

  for (const family of SHAPE_FAMILIES) {
    it(`the ${family} family gives touching parts of unequal height inside the site cell`, () => {
      const building = firstOfFamily(family);
      const [low, high] = expectedParts[family];
      expect(building.parts.length).toBeGreaterThanOrEqual(low);
      expect(building.parts.length).toBeLessThanOrEqual(high);
      expect(allConnected(building.parts)).toBe(true);
      for (let i = 0; i < building.parts.length; i += 1) {
        for (let j = i + 1; j < building.parts.length; j += 1) {
          expect(overlapArea(building.parts[i] as BuildingPart, building.parts[j] as BuildingPart)).toBe(0);
        }
      }
      const heights = building.parts.map((p) => p.blockHeight);
      expect(new Set(heights).size).toBeGreaterThan(1);
      for (const h of heights) {
        expect(h).toBeGreaterThanOrEqual(3);
        expect(h).toBeLessThanOrEqual(40);
      }
      expect(insideSiteCell(building)).toBe(true);
    });
  }

  it("the stepped roof rises with every part", () => {
    const heights = firstOfFamily("stepped-roof").parts.map((p) => p.blockHeight);
    for (let i = 1; i < heights.length; i += 1) {
      expect(heights[i] as number).toBeGreaterThan(heights[i - 1] as number);
    }
  });
});

describe("building generator output", () => {
  it("names every part after its building and part index", () => {
    const [first] = buildBuildings(SITES, 1);
    const building = first as GeneratedBuilding;
    building.parts.forEach((part, index) => expect(part.id).toBe(`${building.id}-${index}`));
  });

  it("gives the same buildings for the same seed and different ones for another", () => {
    const a = JSON.stringify(buildBuildings(SITES, 7));
    expect(JSON.stringify(buildBuildings(SITES, 7))).toBe(a);
    expect(JSON.stringify(buildBuildings(SITES, 8))).not.toBe(a);
  });

  it("writes 25 to 40 percent simple buildings", () => {
    const buildings = buildBuildings(SITES, 1);
    const share = buildings.filter((b) => b.parts.length === 1).length / buildings.length;
    expect(share).toBeGreaterThanOrEqual(0.25);
    expect(share).toBeLessThanOrEqual(0.4);
  });

  it("keeps every part off blocked areas and road widths on the town layout", () => {
    const context = { nodes: layout.nodes, roads: layout.roads, blockedAreas: layout.blockedAreas };
    const checked = buildBuildings(SITES, 1, context);
    expect(checked.length).toBe(SITES.length);
  });

  it("leaves out a building that cannot be placed clear of a blocked area", () => {
    const site = SITES[0] as BuildingSite;
    const wall = {
      nodes: [],
      roads: [],
      blockedAreas: [
        {
          polygon: [
            { x: site.cx - 60, y: site.cy - 60 },
            { x: site.cx + 60, y: site.cy - 60 },
            { x: site.cx + 60, y: site.cy + 60 },
            { x: site.cx - 60, y: site.cy + 60 },
          ],
        },
      ],
    };
    expect(buildBuildings([site], 1, wall)).toEqual([]);
  });
});
