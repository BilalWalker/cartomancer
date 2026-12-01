import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { Engine, isNoUsableRoad, snapToRoad } from "@kit/index.js";
import type { EngineMap, RoadData } from "@kit/index.js";
import { runCheck } from "../src/model/check.js";
import { documentToText } from "../src/model/serialize.js";
import type { Document, Problem } from "../src/model/types.js";
import { checkDocument } from "./generators.js";

const make = () => new Engine();

function loadedMap(doc: Document): EngineMap {
  const engine = new Engine();
  const result = engine.loadMap(documentToText(doc));
  if ("errors" in result) throw new Error(result.errors.map((e) => e.message).join("; "));
  return engine.getMap()!;
}

/** Where a snapped point sits: on a node, or inside a road. */
type Where = { node: string } | { road: RoadData; along: number };

function whereIs(map: EngineMap, p: { x: number; y: number }): Where | undefined {
  const snapped = snapToRoad(map, p);
  if (isNoUsableRoad(snapped)) return undefined;
  const road = map.roads.find((r) => r.id === snapped.roadId)!;
  for (const id of [road.fromNodeId, road.toNodeId]) {
    const n = map.nodes.find((q) => q.id === id)!;
    if (Math.hypot(n.x - snapped.x, n.y - snapped.y) <= 1e-9) return { node: id };
  }
  return { road, along: snapped.distanceAlongRoad };
}

/** Plain breadth-first search over usable roads, honouring one-way roads. */
function reachable(map: EngineMap, from: Where, to: Where): boolean {
  const roads = map.roads.filter((r) => map.usableRoadIds.has(r.id));
  const seen = new Set<string>();
  const queue: string[] = [];
  const visit = (id: string): void => {
    if (!seen.has(id)) {
      seen.add(id);
      queue.push(id);
    }
  };
  if ("node" in from) visit(from.node);
  else {
    visit(from.road.toNodeId);
    if (from.road.oneWay !== true) visit(from.road.fromNodeId);
  }
  while (queue.length > 0) {
    const at = queue.shift()!;
    for (const r of roads) {
      if (r.fromNodeId === at) visit(r.toNodeId);
      if (r.toNodeId === at && r.oneWay !== true) visit(r.fromNodeId);
    }
  }
  if ("node" in to) return seen.has(to.node);
  if (seen.has(to.road.fromNodeId)) return true;
  if (to.road.oneWay !== true && seen.has(to.road.toNodeId)) return true;
  if ("road" in from && from.road.id === to.road.id) {
    return to.along === from.along || to.along > from.along || to.road.oneWay !== true;
  }
  return false;
}

describe("Property 11: Cut-off Places agree with a plain search", () => {
  /** **Validates: Requirements 8.4** */
  it("reports exactly the Places a breadth-first search cannot reach from the first Place", () => {
    fc.assert(
      fc.property(checkDocument, (doc) => {
        const map = loadedMap(doc);
        const reported = runCheck(doc, make)
          .filter((p) => p.code === "cut-off-place")
          .map((p) => p.item!.id)
          .sort();

        const expected: string[] = [];
        const first = doc.places[0];
        if (first !== undefined) {
          const start = whereIs(map, first);
          if (start !== undefined) {
            for (const place of doc.places.slice(1)) {
              const target = whereIs(map, place);
              if (target === undefined || !reachable(map, start, target)) expected.push(place.id);
            }
          }
        }
        expect(reported).toEqual(expected.sort());
      }),
      { numRuns: 150 },
    );
  });

  it("is exercised: some generated Documents have cut-off Places and some have none", () => {
    let cut = 0;
    let clear = 0;
    fc.assert(
      fc.property(checkDocument, (doc) => {
        const any = runCheck(doc, make).some((p) => p.code === "cut-off-place");
        if (any) cut++;
        else clear++;
      }),
      { numRuns: 100 },
    );
    expect(cut).toBeGreaterThan(0);
    expect(clear).toBeGreaterThan(0);
  });
});

function itemExists(doc: Document, problem: Problem): boolean {
  const item = problem.item;
  if (item === undefined) return true;
  switch (item.type) {
    case "node":
      return doc.nodes.some((n) => n.id === item.id);
    case "road":
      return doc.roads.some((r) => r.id === item.id);
    case "place":
      return doc.places.some((p) => p.id === item.id);
    case "area":
      return doc.blockedAreas.some((a) => a.id === item.id);
    case "prop":
      return doc.props.some((p) => p.id === item.id);
  }
}

describe("Property 12: Problems name real items", () => {
  /** **Validates: Requirements 8.3, 8.7** */
  it("names existing items, covers every blocked road and lists nothing twice", () => {
    fc.assert(
      fc.property(checkDocument, (doc) => {
        const problems = runCheck(doc, make);
        for (const p of problems) expect(itemExists(doc, p)).toBe(true);

        const engine = new Engine();
        engine.loadMap(documentToText(doc));
        for (const { roadId } of engine.getBlockedRoads()) {
          expect(problems.some((p) => p.code === "blocked-road" && p.item?.id === roadId)).toBe(true);
        }

        const keys = problems.map((p) => JSON.stringify([p.code, p.item, p.params]));
        expect(new Set(keys).size).toBe(keys.length);
      }),
      { numRuns: 150 },
    );
  });
});
