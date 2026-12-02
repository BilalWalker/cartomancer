import { describe, expect, it } from "vitest";

import {
  buildBuildings,
  ENVELOPE,
  partHitsPolygon,
  partRect,
  partSegmentDistance,
  SHAPE_FAMILIES,
  type BuildingPart,
  type BuildingSite,
  type GeneratedBuilding,
  type ShapeFamily,
} from "../src/building-generator";
import { buildSites, GRID_COLUMNS, GRID_ROWS, layout, MARGIN_Y, SPACING } from "../src/city-layout";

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
    // The town's own sites: they are turned with the bent streets around them.
    const sites = buildSites();
    const context = { nodes: layout.nodes, roads: layout.roads, blockedAreas: layout.blockedAreas };
    const checked = buildBuildings(sites, 1, context);
    expect(checked.length).toBe(sites.length);
    const nodes = new Map(layout.nodes.map((n) => [n.id, n]));
    for (const building of checked) {
      for (const part of building.parts) {
        for (const area of layout.blockedAreas) expect(partHitsPolygon(part, area.polygon)).toBe(false);
        // The smallest clearance over all roads, asserted once per part.
        let clearance = Infinity;
        for (const road of layout.roads) {
          const gap = partSegmentDistance(part, nodes.get(road.fromNodeId)!, nodes.get(road.toNodeId)!);
          clearance = Math.min(clearance, gap - road.width / 2);
        }
        expect(clearance).toBeGreaterThanOrEqual(1);
      }
    }
  });

  it("turns a building by any angle around its site and measures its footprint there", () => {
    const part: BuildingPart = {
      id: "p", kind: "building", x: 100, y: 100, width: 40, height: 20, rotationDegrees: 30, blockHeight: 10,
    };
    // A point on the part's long axis, 5 beyond its short side, is 5 away.
    const rad = (30 * Math.PI) / 180;
    const along = { x: 100 + 25 * Math.cos(rad), y: 100 + 25 * Math.sin(rad) };
    expect(partSegmentDistance(part, along, along)).toBeCloseTo(5, 9);
    // A point across the short axis, 4 beyond the long side, is 4 away.
    const across = { x: 100 - 14 * Math.sin(rad), y: 100 + 14 * Math.cos(rad) };
    expect(partSegmentDistance(part, across, across)).toBeCloseTo(4, 9);
    // A segment through the centre meets it; a small square over one corner hits it.
    expect(partSegmentDistance(part, { x: 60, y: 100 }, { x: 140, y: 100 })).toBe(0);
    const corner = { x: 100 + 20 * Math.cos(rad) - 10 * Math.sin(rad), y: 100 + 20 * Math.sin(rad) + 10 * Math.cos(rad) };
    const square = [
      { x: corner.x - 1, y: corner.y - 1 },
      { x: corner.x + 1, y: corner.y - 1 },
      { x: corner.x + 1, y: corner.y + 1 },
      { x: corner.x - 1, y: corner.y + 1 },
    ];
    expect(partHitsPolygon(part, square)).toBe(true);
    expect(partHitsPolygon(part, square.map((q) => ({ x: q.x + 30, y: q.y + 30 })))).toBe(false);
  });

  it("keeps the parts of a turned building joined as in the upright one", () => {
    const upright: BuildingSite = { id: "s", cx: 500, cy: 500, rotationDegrees: 0 };
    const turned: BuildingSite = { ...upright, rotationDegrees: 17.3 };
    for (let seed = 1; seed <= 20; seed += 1) {
      const [a] = buildBuildings([upright], seed);
      const [b] = buildBuildings([turned], seed);
      expect(b!.parts.length).toBe(a!.parts.length);
      const rad = (17.3 * Math.PI) / 180;
      b!.parts.forEach((part, i) => {
        const ref = a!.parts[i]!;
        expect(part.width).toBe(ref.width);
        expect(part.height).toBe(ref.height);
        expect(part.rotationDegrees).toBe(17.3);
        // The centre is the upright centre turned about the site, to 0.1 unit.
        const dx = ref.x - 500;
        const dy = ref.y - 500;
        expect(Math.abs(part.x - (500 + dx * Math.cos(rad) - dy * Math.sin(rad)))).toBeLessThanOrEqual(0.051);
        expect(Math.abs(part.y - (500 + dx * Math.sin(rad) + dy * Math.cos(rad)))).toBeLessThanOrEqual(0.051);
      });
    }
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
