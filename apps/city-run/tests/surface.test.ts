import { describe, expect, it } from "vitest";
import { Engine } from "@kit/index.js";
import type { EngineMap } from "@kit/index.js";
import { layout } from "../src/city-layout.js";
import fc from "fast-check";
import { makeSurfaceIndex, roadSurface, roadSurfaceAt } from "../src/driving/surface.js";

function load(roads: unknown[], blockedAreas: unknown[] = []): EngineMap {
  const file = {
    formatVersion: 1,
    nodes: [
      { id: "a", x: 0, y: 0 },
      { id: "b", x: 100, y: 0 },
    ],
    roads,
    places: [],
    blockedAreas,
    props: [],
    style: { colors: {}, lineStyles: {} },
  };
  const engine = new Engine();
  const result = engine.loadMap(JSON.stringify(file));
  expect("errors" in result).toBe(false);
  return engine.getMap() as EngineMap;
}

const road = { id: "r1", fromNodeId: "a", toNodeId: "b", width: 8, kind: "main" };

describe("roadSurface", () => {
  const map = load([road]);

  it("is on-road at a road centre", () => {
    expect(roadSurface(map, { x: 50, y: 0 })).toEqual({ onRoad: true });
  });
  it("is off-road farther than half the width", () => {
    expect(roadSurface(map, { x: 50, y: 4.5 })).toEqual({ onRoad: false });
    expect(roadSurface(map, { x: 50, y: -40 })).toEqual({ onRoad: false });
  });
  it("counts exactly half the width as on-road", () => {
    expect(roadSurface(map, { x: 50, y: 4 })).toEqual({ onRoad: true });
  });
  it("is off-road when the map has no usable road", () => {
    const empty = load([]);
    expect(roadSurface(empty, { x: 0, y: 0 })).toEqual({ onRoad: false });
    const blocked = load([road], [
      {
        id: "lake",
        kind: "water",
        polygon: [
          { x: 40, y: -20 },
          { x: 60, y: -20 },
          { x: 60, y: 20 },
          { x: 40, y: 20 },
        ],
      },
    ]);
    expect(blocked.usableRoadIds.size).toBe(0);
    expect(roadSurface(blocked, { x: 10, y: 0 })).toEqual({ onRoad: false });
  });
  it("works on the real city layout", () => {
    const engine = new Engine();
    const result = engine.loadMap(
      JSON.stringify({
        formatVersion: 1,
        nodes: layout.nodes,
        roads: layout.roads,
        places: layout.places,
        blockedAreas: layout.blockedAreas,
        props: layout.props,
        style: { colors: {}, lineStyles: {} },
      }),
    );
    expect("errors" in result).toBe(false);
    const cityMap = engine.getMap() as EngineMap;
    const first = cityMap.roads.find((r) => cityMap.usableRoadIds.has(r.id))!;
    const from = cityMap.nodes.find((n) => n.id === first.fromNodeId)!;
    expect(roadSurface(cityMap, from).onRoad).toBe(true);
  });
});

describe("roadSurfaceAt (cell index)", () => {
  function cityMap(): EngineMap {
    const engine = new Engine();
    const result = engine.loadMap(
      JSON.stringify({
        formatVersion: 1,
        nodes: layout.nodes,
        roads: layout.roads,
        places: layout.places,
        blockedAreas: layout.blockedAreas,
        props: layout.props,
        style: { colors: {}, lineStyles: {} },
      }),
    );
    expect("errors" in result).toBe(false);
    return engine.getMap() as EngineMap;
  }

  it("gives the same answer as the full scan near any road and far from all of them", () => {
    const map = cityMap();
    const index = makeSurfaceIndex(map);
    const nodes = new Map(map.nodes.map((n) => [n.id, n]));
    let onRoad = 0;
    let offRoad = 0;
    fc.assert(
      fc.property(
        fc.nat({ max: map.roads.length - 1 }),
        fc.double({ min: 0, max: 1, noNaN: true }),
        // Sideways offset from the centre line: inside, at the edge and well outside.
        fc.double({ min: -60, max: 60, noNaN: true }),
        (roadIndex, t, side) => {
          const r = map.roads[roadIndex]!;
          const a = nodes.get(r.fromNodeId)!;
          const b = nodes.get(r.toNodeId)!;
          const length = Math.hypot(b.x - a.x, b.y - a.y);
          const p = {
            x: a.x + (b.x - a.x) * t - ((b.y - a.y) / length) * side,
            y: a.y + (b.y - a.y) * t + ((b.x - a.x) / length) * side,
          };
          const expected = roadSurface(map, p);
          if (expected.onRoad) onRoad += 1;
          else offRoad += 1;
          expect(roadSurfaceAt(index, p)).toEqual(expected);
        },
      ),
      { numRuns: 300 },
    );
    // Fixed points make sure both answers were really compared.
    const first = map.roads.find((r) => map.usableRoadIds.has(r.id))!;
    const from = nodes.get(first.fromNodeId)!;
    expect(roadSurfaceAt(index, from)).toEqual({ onRoad: true });
    expect(roadSurfaceAt(index, { x: -70, y: -70 })).toEqual(roadSurface(map, { x: -70, y: -70 }));
    expect(onRoad + offRoad).toBe(300);
  });

  it("agrees at road edges, where half the width decides", () => {
    const map = cityMap();
    const index = makeSurfaceIndex(map);
    const nodes = new Map(map.nodes.map((n) => [n.id, n]));
    for (const r of map.roads.slice(0, 200)) {
      const a = nodes.get(r.fromNodeId)!;
      const b = nodes.get(r.toNodeId)!;
      const length = Math.hypot(b.x - a.x, b.y - a.y);
      const nx = -(b.y - a.y) / length;
      const ny = (b.x - a.x) / length;
      for (const side of [r.width / 2 - 0.01, r.width / 2 + 0.01, -r.width / 2 - 0.01]) {
        const p = { x: (a.x + b.x) / 2 + nx * side, y: (a.y + b.y) / 2 + ny * side };
        expect(roadSurfaceAt(index, p)).toEqual(roadSurface(map, p));
      }
    }
  });

  it("is off-road on a map without roads and outside the indexed area", () => {
    const empty = load([]);
    expect(roadSurfaceAt(makeSurfaceIndex(empty), { x: 0, y: 0 })).toEqual({ onRoad: false });
    const one = load([road]);
    expect(roadSurfaceAt(makeSurfaceIndex(one), { x: 5000, y: 5000 })).toEqual({ onRoad: false });
    expect(roadSurfaceAt(makeSurfaceIndex(one), { x: 50, y: 0 })).toEqual({ onRoad: true });
  });
});
