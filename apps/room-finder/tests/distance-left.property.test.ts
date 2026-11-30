import { describe, it, expect } from "vitest";
import fc from "fast-check";
import { Engine, headingOfSegment } from "@kit/index.js";
import type { MapFile } from "@kit/index.js";

// Small maps: 3 to 6 nodes, a few corridors, no blocked area.
const coord = fc.integer({ min: 0, max: 100 });

const mapArb = fc
  .record({
    points: fc.array(fc.tuple(coord, coord), { minLength: 3, maxLength: 6 }),
    pairs: fc.array(fc.tuple(fc.nat(5), fc.nat(5)), { minLength: 2, maxLength: 8 }),
  })
  .map(({ points, pairs }): MapFile => {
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
      blockedAreas: [],
      props: [],
      style: { colors: {}, lineStyles: {} },
    };
  });

const caseArb = fc.record({
  file: mapArb,
  startRoad: fc.nat(1000),
  startT: fc.integer({ min: 0, max: 1000 }),
  endRoad: fc.nat(1000),
  endT: fc.integer({ min: 0, max: 1000 }),
  // Each entry is the distance walked along the route in one fed position.
  increments: fc.array(fc.integer({ min: 0, max: 80 }), { minLength: 1, maxLength: 25 }),
});

describe("distance left along the route", () => {
  it("Property 5: Distance left never rises while on the route", () => {
    // Feature: room-finder, Property 5: Distance left never rises while on the route
    // **Validates: Requirements 4.8**
    fc.assert(
      fc.property(caseArb, ({ file, startRoad, startT, endRoad, endT, increments }) => {
        const engine = new Engine();
        fc.pre(!("errors" in engine.loadMap(JSON.stringify(file))));
        const map = engine.getMap()!;
        const usable = map.roads.filter((r) => map.usableRoadIds.has(r.id));
        fc.pre(usable.length > 0);
        const spotOn = (pick: number, t: number) => {
          const road = usable[pick % usable.length]!;
          const a = map.nodes.find((n) => n.id === road.fromNodeId)!;
          const b = map.nodes.find((n) => n.id === road.toNodeId)!;
          return { x: a.x + ((b.x - a.x) * t) / 1000, y: a.y + ((b.y - a.y) * t) / 1000 };
        };
        const start = spotOn(startRoad, startT);
        const end = spotOn(endRoad, endT);

        engine.feedPosition({ ...start, headingDegrees: 0 }, 0);
        const route = engine.setDestination({ point: end });
        fc.pre("parts" in route && route.parts.length > 0);
        if (!("parts" in route)) return;

        // Walk the route's own geometry: a position at each cumulative distance.
        let travelled = 0;
        let partIndex = 0;
        let intoPart = 0;
        let previous = Infinity;
        let time = 0;
        for (const increment of [0, ...increments]) {
          travelled = Math.min(route.lengthWorldUnits, travelled + increment);
          // Find the part that holds the travelled distance.
          let walked = 0;
          partIndex = 0;
          for (let i = 0; i < route.parts.length; i += 1) {
            const part = route.parts[i]!;
            const length = Math.hypot(part.end.x - part.start.x, part.end.y - part.start.y);
            if (travelled <= walked + length || i === route.parts.length - 1) {
              partIndex = i;
              intoPart = Math.min(length, Math.max(0, travelled - walked));
              break;
            }
            walked += length;
          }
          const part = route.parts[partIndex]!;
          const length = Math.hypot(part.end.x - part.start.x, part.end.y - part.start.y);
          const t = length === 0 ? 0 : intoPart / length;
          const position = {
            x: part.start.x + (part.end.x - part.start.x) * t,
            y: part.start.y + (part.end.y - part.start.y) * t,
            headingDegrees: headingOfSegment(part.start, part.end),
          };
          time += 100;
          expect(engine.feedPosition(position, time)).toBeUndefined();
          const left = engine.getGuidance().distanceLeftWorldUnits;
          expect(left).toBeDefined();
          if (left === undefined) return;
          expect(left).toBeLessThanOrEqual(previous + 1e-6);
          previous = left;
          expect(engine.getRerouteCount()).toBe(0);
        }
      }),
      { numRuns: 100 },
    );
  });
});
