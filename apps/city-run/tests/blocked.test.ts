import { describe, expect, it } from "vitest";
import { Engine } from "@kit/index.js";
import type { EngineMap } from "@kit/index.js";
import { DEPOT_ID, bend, layout } from "../src/city-layout.js";
import {
  EXTENT_MARGIN,
  insideBlockedArea,
  insideExtent,
  mapExtent,
  pointInPolygon,
} from "../src/driving/blocked.js";

function load(file: Record<string, unknown>): EngineMap {
  const engine = new Engine();
  const result = engine.loadMap(
    JSON.stringify({
      formatVersion: 1,
      nodes: [],
      roads: [],
      places: [],
      blockedAreas: [],
      props: [],
      style: { colors: {}, lineStyles: {} },
      ...file,
    }),
  );
  expect("errors" in result).toBe(false);
  return engine.getMap() as EngineMap;
}

const square = [
  { x: 0, y: 0 },
  { x: 10, y: 0 },
  { x: 10, y: 10 },
  { x: 0, y: 10 },
];

// A U shape open at the top: notch is x 3..7, y 0..6.
const ushape = [
  { x: 0, y: 0 },
  { x: 3, y: 0 },
  { x: 3, y: 6 },
  { x: 7, y: 6 },
  { x: 7, y: 0 },
  { x: 10, y: 0 },
  { x: 10, y: 10 },
  { x: 0, y: 10 },
];

describe("pointInPolygon", () => {
  it("handles a square", () => {
    expect(pointInPolygon({ x: 5, y: 5 }, square)).toBe(true);
    expect(pointInPolygon({ x: 11, y: 5 }, square)).toBe(false);
    expect(pointInPolygon({ x: -1, y: 5 }, square)).toBe(false);
    expect(pointInPolygon({ x: 5, y: 11 }, square)).toBe(false);
  });
  it("counts edge points as inside", () => {
    expect(pointInPolygon({ x: 5, y: 0 }, square)).toBe(true);
    expect(pointInPolygon({ x: 10, y: 4 }, square)).toBe(true);
  });
  it("counts vertices as inside", () => {
    expect(pointInPolygon({ x: 0, y: 0 }, square)).toBe(true);
    expect(pointInPolygon({ x: 10, y: 10 }, square)).toBe(true);
  });
  it("handles a concave polygon", () => {
    expect(pointInPolygon({ x: 5, y: 3 }, ushape)).toBe(false);
    expect(pointInPolygon({ x: 1.5, y: 3 }, ushape)).toBe(true);
    expect(pointInPolygon({ x: 8.5, y: 3 }, ushape)).toBe(true);
    expect(pointInPolygon({ x: 5, y: 8 }, ushape)).toBe(true);
  });
  it("is false for fewer than three points", () => {
    expect(pointInPolygon({ x: 0, y: 0 }, [])).toBe(false);
    expect(pointInPolygon({ x: 0, y: 0 }, [{ x: 0, y: 0 }])).toBe(false);
    expect(
      pointInPolygon({ x: 5, y: 0 }, [
        { x: 0, y: 0 },
        { x: 10, y: 0 },
      ]),
    ).toBe(false);
  });
});

describe("mapExtent and insideExtent", () => {
  it("grows the bounding box by the margin on a small map", () => {
    const map = load({
      nodes: [
        { id: "a", x: 0, y: 0 },
        { id: "b", x: 100, y: 40 },
      ],
      places: [{ id: "p", name: "P", category: "c", x: 120, y: -10 }],
      blockedAreas: [
        {
          id: "w",
          kind: "wall",
          polygon: [
            { x: 10, y: 10 },
            { x: 20, y: 10 },
            { x: 20, y: 70 },
          ],
        },
      ],
    });
    expect(mapExtent(map)).toEqual({
      minX: -EXTENT_MARGIN,
      minY: -10 - EXTENT_MARGIN,
      maxX: 120 + EXTENT_MARGIN,
      maxY: 70 + EXTENT_MARGIN,
    });
  });
  it("includes prop centres", () => {
    const map = load({
      props: [{ id: "t", kind: "tree", x: 500, y: 300, width: 4, height: 4, rotationDegrees: 0 }],
    });
    expect(mapExtent(map).maxX).toBe(500 + EXTENT_MARGIN);
    expect(mapExtent(map).maxY).toBe(300 + EXTENT_MARGIN);
  });
  it("gives a box around the origin for an empty map", () => {
    const extent = mapExtent(load({}));
    expect(insideExtent(extent, { x: 0, y: 0 })).toBe(true);
    expect(insideExtent(extent, { x: EXTENT_MARGIN + 1, y: 0 })).toBe(false);
  });
  it("treats the edge as inside", () => {
    const extent = { minX: 0, minY: 0, maxX: 10, maxY: 10 };
    expect(insideExtent(extent, { x: 10, y: 0 })).toBe(true);
    expect(insideExtent(extent, { x: 10.01, y: 0 })).toBe(false);
  });
});

describe("on the real city map", () => {
  const map = load({
    nodes: layout.nodes,
    roads: layout.roads,
    places: layout.places,
    blockedAreas: layout.blockedAreas,
    props: layout.props,
  });

  it("has an extent that contains every node", () => {
    const extent = mapExtent(map);
    for (const node of map.nodes) expect(insideExtent(extent, node)).toBe(true);
  });
  it("puts the lake centre inside a blocked area", () => {
    // (150, 450) on the grid plan is the middle of the lake; the bend moves it with the town.
    expect(insideBlockedArea(map, bend(150, 450))).toBe(true);
  });
  it("keeps the depot outside every blocked area", () => {
    const depot = map.places.find((p) => p.id === DEPOT_ID)!;
    expect(insideBlockedArea(map, depot)).toBe(false);
  });
});
