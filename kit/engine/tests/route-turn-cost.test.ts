// The cost of a turn: of two ways about as long, the one with fewer turns.

import { describe, expect, it } from "vitest";

import { Engine, type EngineMap } from "../src/index.js";
import { findRoute, TURN_BACK_DEGREES, TURN_DEGREES, turnWeightOf } from "../src/route-finder.js";

// A grid of four columns and three rows, 100 apart. From the bottom left to
// the top right every way that only goes right and up is 500 long; the
// staircase turns four times, the way round the edge once.
//
//   i - j - k - l
//   |   |   |   |
//   e - f - g - h
//   |   |   |   |
//   a - b - c - d
function grid(extra: unknown[] = []): EngineMap {
  const names = ["a", "b", "c", "d", "e", "f", "g", "h", "i", "j", "k", "l"];
  const nodes = names.map((id, i) => ({ id, x: (i % 4) * 100, y: 200 - Math.floor(i / 4) * 100 }));
  const roads: unknown[] = [];
  const road = (from: string, to: string): void => void roads.push({ id: `${from}${to}`, fromNodeId: from, toNodeId: to, width: 6, kind: "side" });
  for (let row = 0; row < 3; row += 1) for (let col = 0; col < 3; col += 1) road(names[row * 4 + col]!, names[row * 4 + col + 1]!);
  for (let row = 0; row < 2; row += 1) for (let col = 0; col < 4; col += 1) road(names[row * 4 + col]!, names[(row + 1) * 4 + col]!);
  const engine = new Engine();
  const result = engine.loadMap(
    JSON.stringify({ formatVersion: 1, nodes, roads: [...roads, ...extra], places: [], blockedAreas: [], props: [], style: { colors: {}, lineStyles: {} } }),
  );
  if ("errors" in result) throw new Error(JSON.stringify(result.errors));
  return engine.getMap()!;
}

/** The turns of a route: changes of direction between one stretch and the next. */
function turns(parts: readonly { start: { x: number; y: number }; end: { x: number; y: number } }[]): number {
  let count = 0;
  for (let i = 1; i < parts.length; i += 1) {
    const a = parts[i - 1]!;
    const b = parts[i]!;
    const cross = (a.end.x - a.start.x) * (b.end.y - b.start.y) - (a.end.y - a.start.y) * (b.end.x - b.start.x);
    if (Math.abs(cross) > 1e-6) count += 1;
  }
  return count;
}

const FROM = { x: 0, y: 200 };
const TO = { point: { x: 300, y: 0 } };

describe("a route with a cost for turns", () => {
  it("is as long as the shortest way and has one turn where the grid allows it", () => {
    const map = grid();
    const plain = findRoute(map, FROM, TO);
    const straight = findRoute(map, FROM, TO, { turnCost: 20 });
    if (!("parts" in plain) || !("parts" in straight)) throw new Error("no way");
    expect(plain.lengthWorldUnits).toBe(500);
    expect(straight.lengthWorldUnits).toBe(500);
    expect(turns(straight.parts)).toBe(1);
    expect(turns(straight.parts)).toBeLessThanOrEqual(turns(plain.parts));
  });

  it("with a cost of 0, or none, is the route as it always was", () => {
    const map = grid();
    const plain = findRoute(map, FROM, TO);
    expect(findRoute(map, FROM, TO, { turnCost: 0 })).toEqual(plain);
    expect(findRoute(map, FROM, TO, {})).toEqual(plain);
    expect(findRoute(map, FROM, TO, { turnCost: -5 })).toEqual(plain);
    expect(findRoute(map, FROM, TO, { turnCost: Number.NaN })).toEqual(plain);
  });

  it("takes a longer way only when the turns it saves cost more than the extra length", () => {
    // Two ways from s to e. The zigzag s-p-q-t-e is 256.1 long with three turns; the way over u is
    // 269.1 long with one turn.
    const engine = new Engine();
    const result = engine.loadMap(
      JSON.stringify({
        formatVersion: 1,
        nodes: [
          { id: "s", x: 0, y: 0 },
          { id: "p", x: 50, y: 40 },
          { id: "q", x: 100, y: 0 },
          { id: "t", x: 150, y: 40 },
          { id: "e", x: 200, y: 0 },
          { id: "u", x: 100, y: -90 },
        ],
        roads: [
          ...["sp", "pq", "qt", "te"].map((id) => ({ id, fromNodeId: id[0], toNodeId: id[1], width: 6, kind: "side" })),
          { id: "su", fromNodeId: "s", toNodeId: "u", width: 6, kind: "side" },
          { id: "ue", fromNodeId: "u", toNodeId: "e", width: 6, kind: "side" },
        ],
        places: [],
        blockedAreas: [],
        props: [],
        style: { colors: {}, lineStyles: {} },
      }),
    );
    if ("errors" in result) throw new Error(JSON.stringify(result.errors));
    const map = engine.getMap()!;
    const way = (cost: number): string[] => {
      const route = findRoute(map, { x: 0, y: 0 }, { point: { x: 200, y: 0 } }, { turnCost: cost });
      if (!("parts" in route)) throw new Error("no way");
      return route.parts.map((part) => part.roadId);
    };
    expect(way(0)).toEqual(["sp", "pq", "qt", "te"]);
    // Three turns at 3 cost 9, one costs 3: 265.1 against 272.1, the zigzag still wins.
    expect(way(3)).toEqual(["sp", "pq", "qt", "te"]);
    // At 10 they cost 30 and 10: 286.1 against 279.1, the way with one turn wins.
    expect(way(10)).toEqual(["su", "ue"]);
  });

  it("counts a gentle bend as no turn, a corner once, and a turn back twice", () => {
    const at = (degrees: number) => ({ x: Math.cos((degrees * Math.PI) / 180), y: Math.sin((degrees * Math.PI) / 180) });
    const east = { x: 5, y: 0 };
    expect(turnWeightOf(east, east)).toBe(0);
    expect(turnWeightOf(east, at(TURN_DEGREES - 1))).toBe(0);
    expect(turnWeightOf(east, at(TURN_DEGREES + 1))).toBe(1);
    expect(turnWeightOf(east, at(90))).toBe(1);
    expect(turnWeightOf(east, at(-90))).toBe(1);
    expect(turnWeightOf(east, at(TURN_BACK_DEGREES - 1))).toBe(1);
    expect(turnWeightOf(east, at(TURN_BACK_DEGREES + 1))).toBe(2);
    expect(turnWeightOf(east, at(180))).toBe(2);
    expect(turnWeightOf(east, { x: 0, y: 0 })).toBe(0);
  });

  it("still finds no way where there is none, with the same reason", () => {
    const map = grid([{ id: "far", fromNodeId: "x1", toNodeId: "x2", width: 6, kind: "side" }].slice(0, 0));
    const engine = new Engine();
    engine.loadMap(
      JSON.stringify({
        formatVersion: 1,
        nodes: [
          { id: "a", x: 0, y: 0 },
          { id: "b", x: 100, y: 0 },
          { id: "c", x: 300, y: 0 },
          { id: "d", x: 400, y: 0 },
        ],
        roads: [
          { id: "ab", fromNodeId: "a", toNodeId: "b", width: 6, kind: "side" },
          { id: "cd", fromNodeId: "c", toNodeId: "d", width: 6, kind: "side" },
        ],
        places: [],
        blockedAreas: [],
        props: [],
        style: { colors: {}, lineStyles: {} },
      }),
    );
    const apart = engine.getMap()!;
    const plain = findRoute(apart, { x: 0, y: 0 }, { point: { x: 400, y: 0 } });
    expect(findRoute(apart, { x: 0, y: 0 }, { point: { x: 400, y: 0 } }, { turnCost: 30 })).toEqual(plain);
    expect(plain).toHaveProperty("reason");
    expect(map.roads.length).toBeGreaterThan(0);
  });
});

describe("the engine option turnCost", () => {
  const text = (): string => {
    const names = ["a", "b", "c", "d", "e", "f", "g", "h", "i", "j", "k", "l"];
    const nodes = names.map((id, i) => ({ id, x: (i % 4) * 100, y: 200 - Math.floor(i / 4) * 100 }));
    const roads: unknown[] = [];
    const road = (from: string, to: string): void => void roads.push({ id: `${from}${to}`, fromNodeId: from, toNodeId: to, width: 6, kind: "side" });
    for (let row = 0; row < 3; row += 1) for (let col = 0; col < 3; col += 1) road(names[row * 4 + col]!, names[row * 4 + col + 1]!);
    for (let row = 0; row < 2; row += 1) for (let col = 0; col < 4; col += 1) road(names[row * 4 + col]!, names[(row + 1) * 4 + col]!);
    return JSON.stringify({ formatVersion: 1, nodes, roads, places: [], blockedAreas: [], props: [], style: { colors: {}, lineStyles: {} } });
  };

  it("is 0 by default, taken by the constructor and by configure, and refused when it is not a number of 0 or more", () => {
    const engine = new Engine({ turnCost: 20 });
    engine.loadMap(text());
    engine.feedPosition({ x: 0, y: 200, headingDegrees: 0 }, 0);
    const route = engine.setDestination(TO);
    if (!("parts" in route)) throw new Error("no way");
    expect(turns(route.parts)).toBe(1);
    expect(engine.configure({ turnCost: -1 })).toHaveProperty("message");
    expect(engine.configure({ turnCost: "many" as never })).toHaveProperty("message");
    expect(engine.configure({ turnCost: 0 })).toBeUndefined();
    const plain = new Engine();
    plain.loadMap(text());
    plain.feedPosition({ x: 0, y: 200, headingDegrees: 0 }, 0);
    expect(engine.setDestination(TO)).toEqual(plain.setDestination(TO));
  });
});
