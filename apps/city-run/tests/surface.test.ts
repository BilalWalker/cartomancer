import { describe, expect, it } from "vitest";
import { Engine } from "@kit/index.js";
import type { EngineMap } from "@kit/index.js";
import { layout } from "../src/city-layout.js";
import { roadSurface } from "../src/driving/surface.js";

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
