// The block and lot generator: the blocks a street network encloses, a
// block moved in from its streets, a block cut into lots, and the buildings.

import { describe, expect, it } from "vitest";

import { pointInPolygon, pointSegmentDistance, type Point2 } from "../../src/generate/curve.js";
import { partCorners, partsTouch, type FrontageProfile } from "../../src/generate/frontage.js";
import { buildBlockLots, cutIntoLots, findBlocks, insetBlock, MIN_LOT_AREA, type LotsInput } from "../../src/generate/lots.js";
import { createRng } from "../../src/generate/rng.js";

type Node = { id: string; x: number; y: number; elevation?: number };
type Road = { fromNodeId: string; toNodeId: string; width: number };

/** A grid of streets: `columns` by `rows` blocks of `size`, every street `width` wide. */
function grid(columns: number, rows: number, size: number, width = 8): { nodes: Node[]; roads: Road[] } {
  const nodes: Node[] = [];
  const roads: Road[] = [];
  for (let j = 0; j <= rows; j += 1) {
    for (let i = 0; i <= columns; i += 1) {
      nodes.push({ id: `n${i}-${j}`, x: i * size, y: j * size });
      if (i > 0) roads.push({ fromNodeId: `n${i - 1}-${j}`, toNodeId: `n${i}-${j}`, width });
      if (j > 0) roads.push({ fromNodeId: `n${i}-${j - 1}`, toNodeId: `n${i}-${j}`, width });
    }
  }
  return { nodes, roads };
}

const area = (polygon: readonly Point2[]): number => {
  let sum = 0;
  polygon.forEach((a, i) => {
    const b = polygon[(i + 1) % polygon.length]!;
    sum += a.x * b.y - b.x * a.y;
  });
  return Math.abs(sum) / 2;
};

const profile: FrontageProfile = {
  lot: [22, 30],
  depth: [22, 30],
  height: [8, 20],
  gap: [2, 3],
  setback: 3,
  skip: 0,
  split: 0,
};

const LAND: Point2[] = [{ x: -500, y: -500 }, { x: 1500, y: -500 }, { x: 1500, y: 1500 }, { x: -500, y: 1500 }];

function input(net: { nodes: Node[]; roads: Road[] }, over: Partial<LotsInput> = {}): LotsInput {
  return { ...net, land: [LAND], shoreMargin: 0, keepOut: [], keepClear: [], profileAt: () => profile, seed: 5, ...over };
}

describe("findBlocks", () => {
  it("finds every block of a grid and not the ground outside it", () => {
    const blocks = findBlocks(...(Object.values(grid(3, 2, 100)) as [Node[], Road[]]));
    expect(blocks).toHaveLength(6);
    for (const block of blocks) {
      expect(block.outline).toHaveLength(4);
      expect(area(block.outline)).toBeCloseTo(10000, 6);
      expect(block.widths).toEqual([8, 8, 8, 8]);
    }
  });

  it("gives each side of a block the width of its street", () => {
    const net = grid(1, 1, 100);
    net.roads[0]!.width = 20;
    const [block] = findBlocks(net.nodes, net.roads);
    expect([...block!.widths].sort((a, b) => a - b)).toEqual([8, 8, 8, 20]);
    // The wide street is the side between its two points.
    const wide = block!.widths.indexOf(20);
    const a = block!.outline[wide]!;
    const b = block!.outline[(wide + 1) % 4]!;
    const ends = [net.roads[0]!.fromNodeId, net.roads[0]!.toNodeId].map((id) => net.nodes.find((n) => n.id === id)!);
    expect(ends.some((n) => n.x === a.x && n.y === a.y) && ends.some((n) => n.x === b.x && n.y === b.y)).toBe(true);
  });

  it("keeps a dead end out of the outline and lists it as a street inside the block", () => {
    const net = grid(1, 1, 100);
    net.nodes.push({ id: "tip", x: 50, y: 50 });
    net.nodes.push({ id: "foot", x: 50, y: 0 });
    // The top side is now two streets through `foot`, and a dead end runs from it into the block.
    net.roads = net.roads.filter((r) => !(r.fromNodeId === "n0-0" && r.toNodeId === "n1-0"));
    net.roads.push(
      { fromNodeId: "n0-0", toNodeId: "foot", width: 8 },
      { fromNodeId: "foot", toNodeId: "n1-0", width: 8 },
      { fromNodeId: "foot", toNodeId: "tip", width: 6 },
    );
    const blocks = findBlocks(net.nodes, net.roads);
    expect(blocks).toHaveLength(1);
    expect(area(blocks[0]!.outline)).toBeCloseTo(10000, 6);
    expect(blocks[0]!.outline.some((p) => p.x === 50 && p.y === 50)).toBe(false);
    expect(blocks[0]!.inner).toHaveLength(1);
    expect(blocks[0]!.inner[0]!.half).toBe(3);
  });

  it("finds no block in a network without a ring, and ignores a street on a bridge", () => {
    const tree = { nodes: [{ id: "a", x: 0, y: 0 }, { id: "b", x: 100, y: 0 }, { id: "c", x: 100, y: 100 }], roads: [{ fromNodeId: "a", toNodeId: "b", width: 8 }, { fromNodeId: "b", toNodeId: "c", width: 8 }] };
    expect(findBlocks(tree.nodes, tree.roads)).toEqual([]);
    const net = grid(1, 1, 100);
    net.nodes[0]!.elevation = 9;
    expect(findBlocks(net.nodes, net.roads)).toEqual([]);
  });
});

describe("insetBlock", () => {
  const square: Point2[] = [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }, { x: 0, y: 100 }];

  it("moves each side in by its own distance, whichever way round the block is given", () => {
    for (const outline of [square, [...square].reverse()]) {
      const moved = insetBlock(outline, [10, 10, 10, 10])!;
      expect(area(moved)).toBeCloseTo(6400, 6);
      for (const p of moved) expect([10, 90]).toContain(Math.round(p.x));
    }
    // One wide street: the block is 100 - 20 - 5 across one way, 100 - 5 - 5 the other.
    expect(area(insetBlock(square, [20, 5, 5, 5])!)).toBeCloseTo(75 * 90, 6);
  });

  it("returns nothing when the streets leave no ground", () => {
    expect(insetBlock(square, [60, 60, 60, 60])).toBeUndefined();
    expect(insetBlock(square.slice(0, 2), [1, 1])).toBeUndefined();
  });
});

describe("cutIntoLots", () => {
  const block: Point2[] = [{ x: 0, y: 0 }, { x: 200, y: 0 }, { x: 200, y: 120 }, { x: 0, y: 120 }];

  it("cuts a block into lots no larger than asked, that together cover the block", () => {
    const lots = cutIntoLots(block, 30, 40, createRng(3));
    expect(lots.length).toBeGreaterThanOrEqual(20);
    let total = 0;
    for (const lot of lots) {
      const xs = lot.map((p) => p.x);
      const ys = lot.map((p) => p.y);
      const w = Math.max(...xs) - Math.min(...xs);
      const h = Math.max(...ys) - Math.min(...ys);
      expect(Math.max(w, h)).toBeLessThanOrEqual(40 + 1e-9);
      expect(Math.min(w, h)).toBeLessThanOrEqual(30 + 1e-9);
      total += area(lot);
    }
    expect(total).toBeCloseTo(200 * 120, 4);
  });

  it("leaves a block that is small enough as one lot, and gives the same lots for the same seed", () => {
    expect(cutIntoLots(block, 300, 300, createRng(1))).toHaveLength(1);
    expect(cutIntoLots(block, 30, 40, createRng(9))).toEqual(cutIntoLots(block, 30, 40, createRng(9)));
    expect(cutIntoLots(block, 30, 40, createRng(9))).not.toEqual(cutIntoLots(block, 30, 40, createRng(10)));
  });

  it("cuts a block that is not a rectangle, every lot inside it", () => {
    const wedge: Point2[] = [{ x: 0, y: 0 }, { x: 220, y: 30 }, { x: 180, y: 150 }, { x: 20, y: 110 }];
    const lots = cutIntoLots(wedge, 30, 30, createRng(4));
    expect(lots.length).toBeGreaterThan(10);
    let total = 0;
    for (const lot of lots) {
      total += area(lot);
      const cx = lot.reduce((s, p) => s + p.x, 0) / lot.length;
      const cy = lot.reduce((s, p) => s + p.y, 0) / lot.length;
      expect(pointInPolygon({ x: cx, y: cy }, wedge)).toBe(true);
    }
    // Slivers smaller than a lot may be dropped, nothing is added.
    expect(total).toBeLessThanOrEqual(area(wedge) + 1e-6);
    expect(total).toBeGreaterThan(area(wedge) - 12 * MIN_LOT_AREA);
  });
});

describe("buildBlockLots", () => {
  it("fills every block of a grid with buildings that touch no street and no neighbour", () => {
    const net = grid(3, 3, 120);
    const built = buildBlockLots(input(net));
    expect(built.blocks).toHaveLength(9);
    // 120 less the streets and setbacks is 106 across: at least three lots each way in every block.
    expect(built.parts.length).toBeGreaterThanOrEqual(9 * 9);
    const at = new Map(net.nodes.map((n) => [n.id, n]));
    for (const part of built.parts) {
      for (const corner of partCorners(part)) {
        for (const road of net.roads) {
          const d = pointSegmentDistance(corner, at.get(road.fromNodeId)!, at.get(road.toNodeId)!);
          expect(d, part.id).toBeGreaterThanOrEqual(road.width / 2 + profile.setback - 0.2);
        }
      }
    }
    for (let i = 0; i < built.parts.length; i += 1) {
      for (let j = i + 1; j < built.parts.length; j += 1) {
        expect(partsTouch(built.parts[i]!, built.parts[j]!, 0.5), `${built.parts[i]!.id} ${built.parts[j]!.id}`).toBe(false);
      }
    }
    expect(new Set(built.parts.map((p) => p.id)).size).toBe(built.parts.length);
    expect(built.lots.filter((l) => l.built)).toHaveLength(built.parts.length);
  });

  it("is the same town for the same seed and another for another", () => {
    const net = grid(2, 2, 120);
    expect(buildBlockLots(input(net))).toEqual(buildBlockLots(input(net)));
    expect(buildBlockLots(input(net, { seed: 6 })).parts).not.toEqual(buildBlockLots(input(net)).parts);
  });

  it("builds nothing where there is no profile, in a block too large, off the land, or in a kept area", () => {
    const net = grid(2, 1, 120);
    expect(buildBlockLots(input(net, { profileAt: () => undefined })).parts).toEqual([]);
    expect(buildBlockLots(input(net, { largestBlock: 1000 })).parts).toEqual([]);
    expect(buildBlockLots(input(net, { land: [] })).parts).toEqual([]);
    // Only the left block has a profile.
    const left = buildBlockLots(input(net, { profileAt: (x) => (x < 120 ? profile : undefined) }));
    expect(left.parts.length).toBeGreaterThan(0);
    expect(left.parts.every((p) => p.x < 120)).toBe(true);
    // A park over the right block, and a place in the middle of the left one.
    const park: Point2[] = [{ x: 120, y: -10 }, { x: 250, y: -10 }, { x: 250, y: 130 }, { x: 120, y: 130 }];
    const kept = buildBlockLots(input(net, { keepOut: [park], keepClear: [{ x: 60, y: 60, r: 25 }] }));
    expect(kept.parts.length).toBeGreaterThan(0);
    for (const part of kept.parts) {
      expect(part.x).toBeLessThan(120);
      expect(Math.hypot(part.x - 60, part.y - 60)).toBeGreaterThan(25);
    }
  });

  it("leaves lots empty by the profile's chance, makes houses where it says, and uses its colours and heights", () => {
    const net = grid(2, 2, 120);
    const all = buildBlockLots(input(net)).parts.length;
    const some = buildBlockLots(input(net, { profileAt: () => ({ ...profile, skip: 0.5 }) }));
    expect(some.parts.length).toBeLessThan(all * 0.75);
    expect(some.parts.length).toBeGreaterThan(all * 0.25);
    expect(some.lots.some((l) => !l.built)).toBe(true);
    const houses = buildBlockLots(
      input(net, { profileAt: () => ({ ...profile, houses: true, colors: [["#aa0000", "#550000"], ["#00aa00", "#005500"]] }) }),
    ).parts;
    expect(houses.every((p) => p.kind === "house")).toBe(true);
    expect(new Set(houses.map((p) => `${p.color} ${p.sideColor}`))).toEqual(new Set(["#aa0000 #550000", "#00aa00 #005500"]));
    for (const p of buildBlockLots(input(net)).parts) {
      expect(p.kind).toBe("building");
      expect(p.blockHeight).toBeGreaterThanOrEqual(8);
      expect(p.blockHeight).toBeLessThanOrEqual(20);
      expect(Math.min(p.width, p.height)).toBeGreaterThanOrEqual(4);
    }
  });

  it("keeps buildings off a dead end that runs into a block", () => {
    const net = grid(1, 1, 200);
    net.nodes.push({ id: "foot", x: 100, y: 0 }, { id: "tip", x: 100, y: 120 });
    net.roads = net.roads.filter((r) => !(r.fromNodeId === "n0-0" && r.toNodeId === "n1-0"));
    net.roads.push(
      { fromNodeId: "n0-0", toNodeId: "foot", width: 8 },
      { fromNodeId: "foot", toNodeId: "n1-0", width: 8 },
      { fromNodeId: "foot", toNodeId: "tip", width: 8 },
    );
    const built = buildBlockLots(input(net));
    expect(built.parts.length).toBeGreaterThan(10);
    for (const part of built.parts) {
      for (const corner of partCorners(part)) {
        expect(pointSegmentDistance(corner, { x: 100, y: 0 }, { x: 100, y: 120 })).toBeGreaterThanOrEqual(4);
      }
    }
  });
});
