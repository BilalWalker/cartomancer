// The optional `speed` of a road: the map file field, and the route finder
// looking for the quickest way instead of the shortest when roads have one.

import { describe, expect, it } from "vitest";

import { Engine, saveMap, type EngineMap, type MapFile } from "../src/index.js";
import { findRoute } from "../src/route-finder.js";

// A town street straight from a to b (100 long), and a ring road round it:
// a - c - d - b, 60 + 100 + 60 = 220 long.
//
//   c ----ring---- d
//   |              |
//   a ---street--- b
function file(ringSpeed?: unknown, streetSpeed?: unknown): string {
  const road = (id: string, fromNodeId: string, toNodeId: string, speed: unknown) => ({
    id,
    fromNodeId,
    toNodeId,
    width: 8,
    kind: "main",
    ...(speed === undefined ? {} : { speed }),
  });
  return JSON.stringify({
    formatVersion: 1,
    nodes: [
      { id: "a", x: 0, y: 0 },
      { id: "b", x: 100, y: 0 },
      { id: "c", x: 0, y: -60 },
      { id: "d", x: 100, y: -60 },
    ],
    roads: [road("street", "a", "b", streetSpeed), road("up", "a", "c", ringSpeed), road("ring", "c", "d", ringSpeed), road("down", "d", "b", ringSpeed)],
    places: [],
    blockedAreas: [],
    props: [],
    style: { colors: {}, lineStyles: {} },
  });
}

function loaded(ringSpeed?: unknown, streetSpeed?: unknown): EngineMap {
  const engine = new Engine();
  const result = engine.loadMap(file(ringSpeed, streetSpeed));
  if ("errors" in result) throw new Error(JSON.stringify(result.errors));
  return engine.getMap()!;
}

function way(map: EngineMap): { roads: string[]; length: number } {
  const route = findRoute(map, { x: 0, y: 0 }, { point: { x: 100, y: 0 } });
  if (!("parts" in route)) throw new Error("no way");
  return { roads: route.parts.map((p) => p.roadId), length: route.lengthWorldUnits };
}

describe("road speed in a map file", () => {
  it("is optional, kept by the loader and written back by saveMap", () => {
    const map = loaded(3);
    expect(map.roads.map((r) => r.speed)).toEqual([undefined, 3, 3, 3]);
    const saved = JSON.parse(saveMap(map)) as MapFile;
    expect(saved.roads[0]).not.toHaveProperty("speed");
    expect(saved.roads[1]).toMatchObject({ speed: 3 });
  });

  it("must be a finite number above 0", () => {
    for (const bad of [0, -1, "fast", null, Number.POSITIVE_INFINITY]) {
      const text = bad === Number.POSITIVE_INFINITY ? file(1).replace('"speed":1', '"speed":1e999') : file(bad);
      expect(new Engine().loadMap(text), String(bad)).toHaveProperty("errors");
    }
  });
});

describe("the route finder and road speed", () => {
  it("takes the shortest way when no road has a speed, as before", () => {
    expect(way(loaded())).toEqual({ roads: ["street"], length: 100 });
  });

  it("takes the longer ring road when it is fast enough to be quicker", () => {
    // 220 / 3 = 73.3 is quicker than 100; the length reported is still the real length.
    expect(way(loaded(3))).toEqual({ roads: ["up", "ring", "down"], length: 220 });
    // 220 / 2 = 110 is slower than 100: the street stays the way.
    expect(way(loaded(2))).toEqual({ roads: ["street"], length: 100 });
  });

  it("avoids a slow street", () => {
    // The street at speed 0.4 counts as 250, more than the 220 of the ring.
    expect(way(loaded(undefined, 0.4))).toEqual({ roads: ["up", "ring", "down"], length: 220 });
  });

  it("counts a stretch from the middle of a road by that road's speed", () => {
    const map = loaded(3);
    // From the middle of the street to its end: 50 along the street, or 50 back and 220 / 3 round. The street wins.
    const route = findRoute(map, { x: 50, y: 0 }, { point: { x: 100, y: 0 } });
    if (!("parts" in route)) throw new Error("no way");
    expect(route.parts.map((p) => p.roadId)).toEqual(["street"]);
    expect(route.lengthWorldUnits).toBe(50);
  });

  it("gives the same way for the same speed on every road", () => {
    expect(way(loaded(2, 2))).toEqual(way(loaded()));
  });
});
