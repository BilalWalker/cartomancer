import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import fc from "fast-check";
import { Engine, headingOfSegment, mirrorMap } from "@kit/index.js";
import type { MapFile, Route } from "@kit/index.js";
import { Game } from "../src/game.js";
import { buildSteps } from "../src/steps/step-builder.js";

// A chain of corridors with strictly growing x (one path from the first node
// to the last, no crossings). The first node holds the entrance Room, the
// last node holds the Room "goal", moved off the last corridor by (ox, oy).
const chainArb = fc
  .record({
    points: fc.array(fc.record({ dx: fc.integer({ min: 10, max: 60 }), y: fc.integer({ min: 0, max: 200 }) }), {
      minLength: 3,
      maxLength: 8,
    }),
    ox: fc.integer({ min: 1, max: 20 }),
    oy: fc.integer({ min: -20, max: 20 }),
  })
  .map(({ points, ox, oy }): MapFile => {
    let x = 0;
    const nodes = points.map((p, i) => {
      x += p.dx;
      return { id: `n${i}`, x, y: p.y };
    });
    const first = nodes[0]!;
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
      places: [
        { id: "entrance", name: "Entrance", category: "room", x: first.x, y: first.y },
        { id: "goal", name: "Goal", category: "room", x: last.x + ox, y: last.y + oy },
      ],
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

function sideOf(text: string): "left" | "right" | "ahead" {
  if (text.includes("is on your left.")) return "left";
  if (text.includes("is on your right.")) return "right";
  expect(text).toContain("is ahead.");
  return "ahead";
}

describe("Property 13: first heading follows the first stretch of the route", () => {
  it("the heading fed before the visitor moves is headingOfSegment of the first stretch", () => {
    // Feature: room-finder, Property 13: First heading follows the first stretch of the route
    // **Validates: Requirements 22.1, 22.7**
    fc.assert(
      fc.property(chainArb, (map) => {
        const game = new Game({ mapText: JSON.stringify(map) });
        expect(game.start(0).ok).toBe(true);
        const outcome = game.chooseDestination("goal");
        expect(outcome.routeFound).toBe(true);
        const engine = game.getEngine()!;
        const route = engine.getRoute()!;
        const first = route.parts[0]!;
        const position = engine.getPosition()!;
        expect(position.headingDegrees).toBe(headingOfSegment(first.start, first.end));
        // The place is unchanged and the heading never causes a reroute.
        expect(position.x).toBe(map.nodes[0]!.x);
        expect(position.y).toBe(map.nodes[0]!.y);
        for (let t = 100; t <= 3000; t += 100) game.frame(t);
        expect(engine.getRerouteCount()).toBe(0);
      }),
      { numRuns: 100 },
    );
  });
});

describe("Property 14: mirroring swaps the side of the arrival Step", () => {
  it("left and right swap, ahead stays, distances are the same", () => {
    // Feature: room-finder, Property 14: Mirroring swaps the side of the arrival Step
    // **Validates: Requirements 22.4, 22.6**
    fc.assert(
      fc.property(chainArb, (map) => {
        const mirrored = mirrorMap(map);
        const room = (m: MapFile) => {
          const goal = m.places.find((p) => p.id === "goal")!;
          return { x: goal.x, y: goal.y };
        };
        const steps = buildSteps(routeOf(map), "Goal", room(map));
        const mirroredSteps = buildSteps(routeOf(mirrored), "Goal", room(mirrored));
        const swap = { left: "right", right: "left", ahead: "ahead" } as const;
        expect(sideOf(mirroredSteps.at(-1)!.text)).toBe(swap[sideOf(steps.at(-1)!.text)]);
        expect(mirroredSteps.at(-1)!.distanceWorldUnits).toBe(steps.at(-1)!.distanceWorldUnits);
      }),
      { numRuns: 100 },
    );
  });
});

describe("First guidance line on the clinic floor", () => {
  const clinicText = readFileSync(new URL("../maps/clinic.map.json", import.meta.url), "utf8");

  it("does not tell the visitor to turn before walking unless the route turns at the start", () => {
    const game = new Game({ mapText: clinicText });
    game.start(0);
    const rooms = game.getRooms();
    for (const from of rooms) {
      for (const to of rooms) {
        if (from.id === to.id) continue;
        game.chooseStart(from.id, 0);
        const outcome = game.chooseDestination(to.id);
        if (!outcome.routeFound) continue;
        const parts = game.getEngine()!.getRoute()!.parts;
        const sentence = game.getGuidanceSentence();
        const first = parts.find((p) => p.end.x !== p.start.x || p.end.y !== p.start.y);
        if (first === undefined) continue; // a route of no length has no stretch to face
        // A turn named first must be the first bend of the route, ahead by the first step's distance.
        const named = /^turn (left|right) in (\d+) m/i.exec(sentence);
        if (named !== null) {
          expect(outcome.steps[0]!.turn, `${from.id} to ${to.id}: ${sentence}`).toBe(named[1]!.toLowerCase());
          expect(Number(named[2]), `${from.id} to ${to.id}: ${sentence}`).toBe(
            Math.round(outcome.steps[0]!.distanceWorldUnits),
          );
        }
        expect(sentence, `${from.id} to ${to.id}`).not.toMatch(/^turn (around|back)/i);
        expect(game.getEngine()!.getPosition()!.headingDegrees).toBe(
          headingOfSegment(first.start, first.end),
        );
      }
    }
  });
});
