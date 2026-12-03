import { describe, expect, it } from "vitest";

import { partSegmentDistance } from "../../src/generate/rect.js";
import { distanceToOutline, pointInPolygon } from "../../src/generate/curve.js";
import {
  ROAD_MARGIN,
  buildFrontage,
  partCorners,
  partsTouch,
  type FrontageInput,
  type FrontageProfile,
} from "../../src/generate/frontage.js";
import { buildRoadNet } from "../../src/generate/road-net.js";

const PROFILE: FrontageProfile = {
  lot: [16, 28],
  depth: [14, 22],
  height: [6, 30],
  gap: [2, 8],
  setback: 3,
  skip: 0.1,
  split: 0.5,
};
const LAND = [
  { x: 0, y: 0 },
  { x: 600, y: 0 },
  { x: 600, y: 400 },
  { x: 0, y: 400 },
];
const NET = buildRoadNet([
  { id: "a", kind: "main", width: 10, points: [[60, 200], [300, 170], [540, 210]] },
  { id: "b", kind: "side", width: 7, points: [[300, 60], [310, 340]] },
  { id: "walk", kind: "footpath", width: 4, points: [[80, 320], [240, 330]] },
]);

function input(over: Partial<FrontageInput> = {}): FrontageInput {
  return {
    chains: NET.chains,
    land: [LAND],
    shoreMargin: 20,
    keepOut: [],
    keepClear: [],
    profileAt: () => PROFILE,
    seed: 5,
    ...over,
  };
}

type Parts = ReturnType<typeof buildFrontage>;

/** Parts grouped by building: the id without its part number. */
function byBuilding(parts: Parts): Map<string, Parts> {
  const groups = new Map<string, Parts>();
  for (const part of parts) {
    const key = part.id.replace(/-\d+$/, "");
    groups.set(key, [...(groups.get(key) ?? []), part]);
  }
  return groups;
}

describe("buildFrontage", () => {
  const parts = buildFrontage(input());

  it("builds on both sides of the streets, one or two parts a building", () => {
    const groups = byBuilding(parts);
    expect(groups.size).toBeGreaterThan(20);
    for (const group of groups.values()) expect([1, 2]).toContain(group.length);
    expect([...groups.values()].some((g) => g.length === 2)).toBe(true);
    expect(parts.some((p) => p.y < 150) && parts.some((p) => p.y > 250)).toBe(true);
  });

  it("keeps every part clear of every road, footpaths too", () => {
    for (const part of parts) {
      for (const chain of NET.chains) {
        for (let i = 1; i < chain.points.length; i += 1) {
          const d = partSegmentDistance(part, chain.points[i - 1]!, chain.points[i]!);
          expect(d, part.id + " and " + chain.id).toBeGreaterThanOrEqual(chain.width / 2 + ROAD_MARGIN - 0.2);
        }
      }
    }
  });

  it("keeps buildings apart and on the land, away from the shore", () => {
    const groups = [...byBuilding(parts).values()];
    for (let i = 0; i < groups.length; i += 1) {
      for (let j = i + 1; j < groups.length; j += 1) {
        for (const a of groups[i]!) for (const b of groups[j]!) expect(partsTouch(a, b, 1), a.id + " " + b.id).toBe(false);
      }
    }
    for (const part of parts) {
      for (const corner of partCorners(part)) {
        expect(pointInPolygon(corner, LAND)).toBe(true);
        expect(distanceToOutline(corner, LAND)).toBeGreaterThanOrEqual(19.8);
      }
    }
  });

  it("turns each building to the street and keeps heights in range", () => {
    expect(new Set(parts.map((p) => p.rotationDegrees)).size).toBeGreaterThan(4);
    for (const part of parts) {
      expect(part.blockHeight).toBeGreaterThanOrEqual(4);
      expect(part.blockHeight).toBeLessThanOrEqual(40);
      expect(part.width).toBeGreaterThan(0);
      expect(part.height).toBeGreaterThan(0);
    }
  });

  it("is the same for the same seed and differs for another", () => {
    expect(buildFrontage(input())).toEqual(parts);
    expect(buildFrontage(input({ seed: 6 }))).not.toEqual(parts);
  });

  it("builds nothing where there is no profile, in a kept-out area or on a kept-clear spot", () => {
    expect(buildFrontage(input({ profileAt: () => undefined }))).toEqual([]);
    const west = buildFrontage(input({ profileAt: (x) => (x < 300 ? PROFILE : undefined) }));
    expect(west.length).toBeGreaterThan(0);
    expect(west.every((p) => p.x < 340)).toBe(true);
    const area = [
      { x: 0, y: 0 },
      { x: 300, y: 0 },
      { x: 300, y: 400 },
      { x: 0, y: 400 },
    ];
    const east = buildFrontage(input({ keepOut: [area] }));
    expect(east.length).toBeGreaterThan(0);
    expect(east.every((p) => partCorners(p).every((c) => c.x >= 299.9))).toBe(true);
    const spot = { x: 420, y: 170, r: 30 };
    for (const part of buildFrontage(input({ keepClear: [spot] }))) {
      expect(partSegmentDistance(part, spot, spot)).toBeGreaterThanOrEqual(spot.r - 0.2);
    }
  });

  it("marks houses where the profile says so", () => {
    const houses = buildFrontage(input({ profileAt: () => ({ ...PROFILE, houses: true }) }));
    expect(houses.every((p) => p.kind === "house")).toBe(true);
    expect(parts.every((p) => p.kind === "building" || p.kind === "tower")).toBe(true);
  });
});

describe("frontage with a street or an area of enormous size", () => {
  // A road made 1e9 wide in an editor once filled the generator's grid with
  // one cell for every 64 units of its box, and failed after seconds with
  // "Map maximum size exceeded".
  it("returns at once, with no building, for a street 1e9 wide", () => {
    const net = buildRoadNet([{ id: "a", kind: "main", width: 1e9, points: [[60, 200], [540, 210]] }]);
    expect(buildFrontage(input({ chains: net.chains }))).toEqual([]);
  });

  it("builds along the other streets beside a keep-out area 1e9 across", () => {
    const sea = [
      { x: 700, y: -5e8 },
      { x: 1e9, y: -5e8 },
      { x: 1e9, y: 5e8 },
      { x: 700, y: 5e8 },
    ];
    const plain = buildFrontage(input());
    const beside = buildFrontage(input({ keepOut: [sea] }));
    expect(plain.length).toBeGreaterThan(10);
    expect(beside).toEqual(plain);
  });

  it("builds nothing inside a keep-out area that covers everything", () => {
    const all = [
      { x: -1e9, y: -1e9 },
      { x: 1e9, y: -1e9 },
      { x: 1e9, y: 1e9 },
      { x: -1e9, y: 1e9 },
    ];
    expect(buildFrontage(input({ keepOut: [all] }))).toEqual([]);
  });
});

