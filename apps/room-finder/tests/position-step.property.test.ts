import { describe, it, expect } from "vitest";
import fc from "fast-check";
import { Engine, isNoUsableRoad, snapToRoad } from "@kit/index.js";
import type { EngineMap, MapFile } from "@kit/index.js";
import { insideBlockedArea } from "../src/geometry-helpers.js";
import { STEP_LENGTH_WORLD_UNITS, stepPosition } from "../src/position/position-step.js";
import type { StepDirection } from "../src/position/position-step.js";

// Small maps: 3 to 6 nodes, a few corridors, one blocked rectangle.
const coord = fc.integer({ min: 0, max: 100 });

const mapArb = fc
  .record({
    points: fc.array(fc.tuple(coord, coord), { minLength: 3, maxLength: 6 }),
    pairs: fc.array(fc.tuple(fc.nat(5), fc.nat(5)), { minLength: 2, maxLength: 8 }),
    rect: fc.record({
      x: coord,
      y: coord,
      w: fc.integer({ min: 5, max: 40 }),
      h: fc.integer({ min: 5, max: 40 }),
    }),
  })
  .map(({ points, pairs, rect }): MapFile => {
    const seen = new Set<string>();
    const roads: MapFile["roads"] = [];
    for (const [a, b] of pairs) {
      const i = a % points.length;
      const j = b % points.length;
      const key = i < j ? `${i}-${j}` : `${j}-${i}`;
      if (i === j || seen.has(key)) continue;
      seen.add(key);
      roads.push({ id: `r${roads.length}`, fromNodeId: `n${i}`, toNodeId: `n${j}`, width: 6, kind: "corridor" });
    }
    return {
      formatVersion: 1,
      nodes: points.map(([x, y], i) => ({ id: `n${i}`, x, y })),
      roads,
      places: [],
      blockedAreas: [
        {
          id: "wall",
          kind: "wall",
          polygon: [
            { x: rect.x, y: rect.y },
            { x: rect.x + rect.w, y: rect.y },
            { x: rect.x + rect.w, y: rect.y + rect.h },
            { x: rect.x, y: rect.y + rect.h },
          ],
        },
      ],
      props: [],
      style: { colors: {}, lineStyles: {} },
    };
  });

const directionArb = fc.constantFrom<StepDirection>("forward", "back", "left", "right");

const caseArb = fc.record({
  file: mapArb,
  pick: fc.nat(1000),
  t: fc.integer({ min: 0, max: 1000 }),
  heading: fc.integer({ min: 0, max: 359 }),
  steps: fc.array(directionArb, { minLength: 1, maxLength: 15 }),
});

function load(file: MapFile): EngineMap | undefined {
  const engine = new Engine();
  if ("errors" in engine.loadMap(JSON.stringify(file))) return undefined;
  return engine.getMap();
}

describe("Position_Step properties", () => {
  it("Property 4: Position_Step stays on a usable corridor and outside every blocked area", () => {
    // Feature: room-finder, Property 4: Position_Step stays on a usable corridor and outside every blocked area
    // **Validates: Requirements 4.2, 4.7**
    fc.assert(
      fc.property(caseArb, ({ file, pick, t, heading, steps }) => {
        const map = load(file);
        fc.pre(map !== undefined);
        if (map === undefined) return;
        const usable = map.roads.filter((r) => map.usableRoadIds.has(r.id));
        fc.pre(usable.length > 0);
        const road = usable[pick % usable.length]!;
        const from = map.nodes.find((n) => n.id === road.fromNodeId)!;
        const to = map.nodes.find((n) => n.id === road.toNodeId)!;
        const start = {
          x: from.x + ((to.x - from.x) * t) / 1000,
          y: from.y + ((to.y - from.y) * t) / 1000,
          headingDegrees: heading,
        };
        fc.pre(!insideBlockedArea(map, start));

        let position = start;
        for (const direction of steps) {
          position = stepPosition(map, position, direction, STEP_LENGTH_WORLD_UNITS);
          expect(Number.isFinite(position.x)).toBe(true);
          expect(Number.isFinite(position.y)).toBe(true);
          expect(Number.isFinite(position.headingDegrees)).toBe(true);
          const snapped = snapToRoad(map, position);
          expect(isNoUsableRoad(snapped)).toBe(false);
          if (isNoUsableRoad(snapped)) return;
          expect(Math.hypot(snapped.x - position.x, snapped.y - position.y)).toBeLessThanOrEqual(1e-6);
          expect(insideBlockedArea(map, position)).toBe(false);
        }
      }),
      { numRuns: 100 },
    );
  });
});
