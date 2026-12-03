// The street patterns: a grid inside a shape, and rings with spokes.

import { describe, expect, it } from "vitest";

import { buildBlockLots, findBlocks } from "../../src/generate/lots.js";
import { buildRoadNet } from "../../src/generate/road-net.js";
import { gridStreets, ringStreets } from "../../src/generate/street-patterns.js";

const SQUARE = [[0, 0], [400, 0], [400, 300], [0, 300]] as const;

describe("gridStreets", () => {
  it("fills a shape with two families of straight streets from edge to edge", () => {
    const streets = gridStreets({ id: "g", within: SQUARE, angleDegrees: 0, spacing: [100, 100], width: 6 });
    const a = streets.filter((s) => s.id.startsWith("g-a"));
    const b = streets.filter((s) => s.id.startsWith("g-b"));
    // Through the middle (200, 150): along x at y = 50, 150, 250; along y at x = 0 .. 400.
    expect(a.map((s) => s.points[0]![1]).sort((p, q) => p - q)).toEqual([50, 150, 250]);
    for (const s of a) expect(s.points.map((p) => p[0])).toEqual([0, 400]);
    expect(b.map((s) => s.points[0]![0]).sort((p, q) => p - q)).toEqual([100, 200, 300]);
    for (const s of b) expect([...s.points.map((p) => p[1])].sort((p, q) => p - q)).toEqual([0, 300]);
    expect(new Set(streets.map((s) => s.id)).size).toBe(streets.length);
    expect(streets.every((s) => s.kind === "side" && s.width === 6)).toBe(true);
  });

  it("turns with the angle, keeps every street inside the shape, and passes through the given point", () => {
    const streets = gridStreets({ id: "g", within: SQUARE, angleDegrees: 30, spacing: [80, 80], width: 6, through: [120, 90] });
    expect(streets.length).toBeGreaterThan(6);
    const u = [Math.cos(Math.PI / 6), Math.sin(Math.PI / 6)];
    let throughPoint = 0;
    for (const s of streets) {
      const [p, q] = s.points as [readonly [number, number], readonly [number, number]];
      for (const [x, y] of [p, q]) {
        expect(x).toBeGreaterThanOrEqual(-0.1);
        expect(x).toBeLessThanOrEqual(400.1);
        expect(y).toBeGreaterThanOrEqual(-0.1);
        expect(y).toBeLessThanOrEqual(300.1);
      }
      const length = Math.hypot(q[0] - p[0], q[1] - p[1]);
      const along = Math.abs(((q[0] - p[0]) * u[0]! + (q[1] - p[1]) * u[1]!) / length);
      // Each street runs along the angle or square across it.
      expect(along > 0.999 || along < 0.02, s.id).toBe(true);
      // Distance of (120, 90) from the street's line.
      const off = Math.abs((120 - p[0]) * (q[1] - p[1]) - (90 - p[1]) * (q[0] - p[0])) / length;
      if (off < 0.2) throughPoint += 1;
    }
    expect(throughPoint).toBe(2);
  });

  it("makes every n-th street a main street, and leaves a hole and short stubs out", () => {
    const mains = gridStreets({ id: "g", within: SQUARE, angleDegrees: 0, spacing: [50, 50], width: 6, mainEvery: 2, mainWidth: 9 });
    expect(mains.some((s) => s.kind === "main" && s.width === 9)).toBe(true);
    expect(mains.some((s) => s.kind === "side" && s.width === 6)).toBe(true);
    const hole = { x: 200, y: 150, r: 60 };
    const holed = gridStreets({ id: "g", within: SQUARE, holes: [hole], angleDegrees: 0, spacing: [100, 100], width: 6, shortest: 50 });
    // The two streets through the middle are each cut in two, ending on the hole's edge.
    expect(holed).toHaveLength(8);
    // By default a stretch shorter than the spacing is left out: the two stubs of 90 above and below the hole.
    expect(gridStreets({ id: "g", within: SQUARE, holes: [hole], angleDegrees: 0, spacing: [100, 100], width: 6 })).toHaveLength(6);
    for (const s of holed) {
      for (const [x, y] of s.points) expect(Math.hypot(x - hole.x, y - hole.y)).toBeGreaterThanOrEqual(hole.r - 0.1);
    }
    expect(holed.filter((s) => s.points.some(([x, y]) => Math.abs(Math.hypot(x - hole.x, y - hole.y) - hole.r) < 0.1))).toHaveLength(4);
    expect(gridStreets({ id: "g", within: SQUARE, angleDegrees: 0, spacing: [100, 100], width: 6, shortest: 350 }).every((s) => s.id.startsWith("g-a"))).toBe(true);
    expect(gridStreets({ id: "g", within: SQUARE.slice(0, 2), angleDegrees: 0, spacing: [100, 100], width: 6 })).toEqual([]);
  });
});

describe("ringStreets", () => {
  it("makes a closed ring for each radius and spokes from the innermost to the outermost", () => {
    const streets = ringStreets({ id: "r", centre: [500, 400], radii: [50, 120, 200], spokes: 6, width: 6, outerWidth: 9 });
    const rings = streets.filter((s) => s.closed === true);
    expect(rings).toHaveLength(3);
    rings.forEach((ring, i) => {
      for (const [x, y] of ring.points) expect(Math.hypot(x - 500, y - 400)).toBeCloseTo([50, 120, 200][i]!, 0);
      expect(ring.points.length).toBeGreaterThanOrEqual(12);
    });
    expect(rings[2]!.kind).toBe("main");
    expect(rings[2]!.width).toBe(9);
    expect(rings[0]!.kind).toBe("side");
    const spokes = streets.filter((s) => s.closed !== true);
    expect(spokes).toHaveLength(6);
    for (const spoke of spokes) {
      expect(Math.hypot(spoke.points[0]![0] - 500, spoke.points[0]![1] - 400)).toBeCloseTo(50, 0);
      expect(Math.hypot(spoke.points[1]![0] - 500, spoke.points[1]![1] - 400)).toBeCloseTo(200, 0);
    }
  });

  it("adds shorter spokes further out, runs spokes to the centre when asked, and is one ring with none", () => {
    const extra = ringStreets({ id: "r", centre: [0, 0], radii: [50, 120, 200], spokes: 4, extraSpokes: 2, width: 6 });
    const short = extra.filter((s) => /spoke\d+-\d+/.test(s.id));
    expect(short).toHaveLength(8);
    for (const s of short) expect(Math.hypot(s.points[0]![0], s.points[0]![1])).toBeCloseTo(120, 0);
    const hub = ringStreets({ id: "r", centre: [10, 20], radii: [80], spokes: 5, width: 6, toCentre: true });
    expect(hub.filter((s) => s.closed !== true).every((s) => s.points[0]![0] === 10 && s.points[0]![1] === 20)).toBe(true);
    expect(ringStreets({ id: "r", centre: [0, 0], radii: [80], spokes: 0, width: 6 })).toHaveLength(1);
    expect(ringStreets({ id: "r", centre: [0, 0], radii: [], spokes: 4, width: 6 })).toEqual([]);
  });
});

describe("the patterns as a town", () => {
  it("a grid round a round district becomes one road network whose blocks can all be built on", () => {
    const outline = [[0, 0], [700, 0], [700, 600], [0, 600]] as const;
    const hole = { x: 350, y: 300, r: 170 };
    const net = buildRoadNet([
      { id: "edge", kind: "main", width: 10, closed: true, points: [[0, 0], [350, 0], [700, 0], [700, 300], [700, 600], [350, 600], [0, 600], [0, 300]] },
      ...gridStreets({ id: "g", within: outline, holes: [hole], angleDegrees: 0, spacing: [90, 90], width: 6 }),
      ...ringStreets({ id: "r", centre: [hole.x, hole.y], radii: [50, 110, hole.r], spokes: 6, width: 6, outerWidth: 8 }),
    ]);
    // Every street that ends on the hole's edge is joined to the outer ring: no dead ends there.
    const degree = new Map<string, number>();
    for (const road of net.roads) {
      degree.set(road.fromNodeId, (degree.get(road.fromNodeId) ?? 0) + 1);
      degree.set(road.toNodeId, (degree.get(road.toNodeId) ?? 0) + 1);
    }
    const loose = net.nodes.filter((n) => degree.get(n.id) === 1 && Math.abs(Math.hypot(n.x - hole.x, n.y - hole.y) - hole.r) < 20);
    expect(loose).toEqual([]);
    const blocks = findBlocks(net.nodes, net.roads);
    expect(blocks.length).toBeGreaterThan(40);
    const built = buildBlockLots({
      nodes: net.nodes,
      roads: net.roads,
      land: [[{ x: -50, y: -50 }, { x: 750, y: -50 }, { x: 750, y: 650 }, { x: -50, y: 650 }]],
      shoreMargin: 0,
      keepOut: [],
      keepClear: [],
      profileAt: () => ({ lot: [18, 24], depth: [18, 24], height: [6, 12], gap: [2, 3], setback: 3, skip: 0, split: 0 }),
      seed: 3,
    });
    expect(built.parts.length).toBeGreaterThan(300);
  });
});
