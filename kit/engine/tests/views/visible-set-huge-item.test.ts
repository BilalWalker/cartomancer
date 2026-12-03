import { describe, expect, it } from "vitest";
import type { EngineMap } from "../../src/types.js";
import { MAX_CELLS_PER_ITEM, buildSpatialIndex, computeVisibleSet } from "../../src/views/visible-set.js";

// An item of enormous size (a block made 1e9 wide in an editor, a road to a
// node a million units away) once got one grid cell for every cell of its
// box: the build ran for seconds and then failed with "Map maximum size
// exceeded". Such an item is now kept apart and tested against every region.

function map(over: Partial<EngineMap> = {}): EngineMap {
  return {
    formatVersion: 1,
    nodes: [
      { id: "n1", x: 0, y: 0 },
      { id: "n2", x: 100, y: 0 },
      { id: "n3", x: 100, y: 40 },
    ],
    roads: [
      { id: "r1", fromNodeId: "n1", toNodeId: "n2", width: 6, kind: "main" },
      { id: "r2", fromNodeId: "n2", toNodeId: "n3", width: 4, kind: "side" },
    ],
    places: [{ id: "p1", name: "Bank", category: "shop", x: 50, y: 5 }],
    blockedAreas: [],
    props: [{ id: "b1", kind: "house", x: 20, y: 20, width: 10, height: 4, rotationDegrees: 0 }],
    style: { colors: {}, lineStyles: {} },
    usableRoadIds: new Set(["r1", "r2"]),
    blockedRoads: [],
    ...over,
  };
}

describe("a spatial index with an item of enormous size", () => {
  it("is built at once for a block 1e9 wide, and the block is found wherever it reaches", () => {
    const huge = { id: "huge", kind: "block", x: 0, y: 0, width: 1e9, height: 1e9, rotationDegrees: 30 };
    const index = buildSpatialIndex(map({ props: [...map().props, huge] }));
    expect(index.cells.size).toBeLessThan(100);
    expect(index.wide).toEqual([index.items.findIndex((item) => item.id === "huge")]);
    const near = computeVisibleSet(index, { minX: 0, minY: 0, maxX: 60, maxY: 30 });
    expect([...near.propIds].sort()).toEqual(["b1", "huge"]);
    expect([...near.roadIds]).toEqual(["r1"]);
    const far = computeVisibleSet(index, { minX: 4e8, minY: -4e8, maxX: 4e8 + 50, maxY: -4e8 + 50 });
    expect([...far.propIds]).toEqual(["huge"]);
    const beyond = computeVisibleSet(index, { minX: 3e9, minY: 3e9, maxX: 3e9 + 50, maxY: 3e9 + 50 });
    expect(beyond.propIds.size).toBe(0);
  });

  it("is built at once for a road to a node a million units away and an area as large", () => {
    const base = map();
    const index = buildSpatialIndex(
      map({
        nodes: [...base.nodes, { id: "far", x: 1e6, y: 1e6 }],
        roads: [...base.roads, { id: "long", fromNodeId: "n1", toNodeId: "far", width: 6, kind: "main" }],
        blockedAreas: [{ id: "sea", kind: "water", polygon: [{ x: -1e7, y: -1e7 }, { x: 1e7, y: -1e7 }, { x: 0, y: 1e7 }] }],
      }),
    );
    expect(index.cells.size).toBeLessThan(100);
    expect(index.wide?.length).toBe(2);
    const set = computeVisibleSet(index, { minX: 5e5, minY: 5e5, maxX: 5e5 + 10, maxY: 5e5 + 10 });
    expect([...set.roadIds]).toEqual(["long"]);
    expect([...set.blockedAreaIds]).toEqual(["sea"]);
    expect(set.roadsTested).toBe(1);
  });

  it("keeps an item of usual size in the cells, up to the limit for one item", () => {
    const index = buildSpatialIndex(map());
    expect(index.wide ?? []).toEqual([]);
    expect(MAX_CELLS_PER_ITEM).toBeGreaterThanOrEqual(1024);
    // The cell is 70 (the median road length): a block 2000 square overlaps about 900 cells and stays in them.
    const big = { id: "big", kind: "block", x: 0, y: 0, width: 2000, height: 2000, rotationDegrees: 0 };
    const withBig = buildSpatialIndex(map({ props: [big] }));
    expect(withBig.wide ?? []).toEqual([]);
    expect(withBig.cells.size).toBeGreaterThan(800);
  });
});
