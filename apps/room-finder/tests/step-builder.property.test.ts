import { describe, it, expect } from "vitest";
import fc from "fast-check";
import { Engine, classifyTurn, headingOfSegment, mirrorMap } from "@kit/index.js";
import type { MapFile, Route, Turn } from "@kit/index.js";
import { buildSteps } from "../src/steps/step-builder.js";
import type { Step } from "../src/steps/step-builder.js";

// A chain of corridors with strictly growing x: exactly one path from the
// first node to the last, no crossings, and every bend is left, right or
// straight on. Small on purpose (3 to 8 nodes).
const chainArb = fc
  .array(fc.record({ dx: fc.integer({ min: 10, max: 60 }), y: fc.integer({ min: 0, max: 200 }) }), {
    minLength: 3,
    maxLength: 8,
  })
  .map((points): MapFile => {
    let x = 0;
    const nodes = points.map((p, i) => {
      x += p.dx;
      return { id: `n${i}`, x, y: p.y };
    });
    const last = nodes[nodes.length - 1]!;
    return {
      formatVersion: 1,
      nodes,
      roads: nodes.slice(1).map((n, i) => ({
        id: `r${i}`,
        fromNodeId: nodes[i]!.id,
        toNodeId: n.id,
        width: 6,
        kind: "corridor" as const,
      })),
      places: [{ id: "goal", name: "Goal", category: "room", x: last.x, y: last.y }],
      blockedAreas: [],
      props: [],
      style: { colors: {}, lineStyles: {} },
    };
  });

function routeOf(map: MapFile): Route {
  const engine = new Engine();
  expect("errors" in engine.loadMap(JSON.stringify(map))).toBe(false);
  const first = map.nodes[0]!;
  engine.feedPosition({ x: first.x, y: first.y, headingDegrees: 0 }, 0);
  const result = engine.setDestination({ placeId: "goal" });
  expect(result).toHaveProperty("parts");
  return result as Route;
}

function countTurns(route: Route): number {
  let count = 0;
  let before: number | undefined;
  for (const p of route.parts) {
    if (Math.hypot(p.end.x - p.start.x, p.end.y - p.start.y) === 0) continue;
    const heading = headingOfSegment(p.start, p.end);
    if (before !== undefined) {
      let delta = (((heading - before) % 360) + 360) % 360;
      if (delta > 180) delta -= 360;
      if (classifyTurn(delta) !== "straight-on") count += 1;
    }
    before = heading;
  }
  return count;
}

const swap = (turn: Turn | undefined): Turn | undefined =>
  turn === "left" ? "right" : turn === "right" ? "left" : turn;

describe("Step_Builder properties", () => {
  it("Property 6: Step_List distance sums to the route length", () => {
    // Feature: room-finder, Property 6: Step_List distance sums to the route length
    // **Validates: Requirements 7.7**
    fc.assert(
      fc.property(chainArb, (map) => {
        const route = routeOf(map);
        const steps = buildSteps(route, "Goal");
        const total = steps.reduce((sum, s) => sum + s.distanceWorldUnits, 0);
        expect(Math.abs(total - route.lengthWorldUnits)).toBeLessThanOrEqual(0.01);
      }),
      { numRuns: 100 },
    );
  });

  it("Property 7: Step_List length is bounded by turns plus one", () => {
    // Feature: room-finder, Property 7: Step_List length is bounded by turns plus one
    // **Validates: Requirements 7.8**
    fc.assert(
      fc.property(chainArb, (map) => {
        const route = routeOf(map);
        const steps = buildSteps(route, "Goal");
        expect(steps.length).toBeGreaterThanOrEqual(1);
        expect(steps.length).toBeLessThanOrEqual(countTurns(route) + 1);
        expect(steps[steps.length - 1]?.turn).toBeUndefined();
      }),
      { numRuns: 100 },
    );
  });

  it("Property 8: Mirroring a map swaps left Steps for right Steps", () => {
    // Feature: room-finder, Property 8: Mirroring a map swaps left Steps for right Steps
    // **Validates: Requirements 7.9**
    fc.assert(
      fc.property(chainArb, (map) => {
        const steps: Step[] = buildSteps(routeOf(map), "Goal");
        const mirrored: Step[] = buildSteps(routeOf(mirrorMap(map)), "Goal");
        expect(mirrored.map((s) => s.turn)).toEqual(steps.map((s) => swap(s.turn)));
        expect(mirrored.map((s) => s.distanceWorldUnits)).toEqual(steps.map((s) => s.distanceWorldUnits));
        steps.forEach((s, i) => {
          if (s.turn === undefined || s.turn === "turn-back") expect(mirrored[i]?.text).toBe(s.text);
          else expect(mirrored[i]?.text).not.toBe(s.text);
        });
      }),
      { numRuns: 100 },
    );
  });
});
