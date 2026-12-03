// The checks every hand-drawn map plan must pass, shared by the test file of
// each plan: its written files are current, the engine accepts the map, the
// roads form a sound network and the buildings stand clear of them.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { Engine } from "@kit/index.js";

import { partSegmentDistance, type BuildingPart } from "../../src/building-generator.js";
import { buildPlan } from "../../src/maps/build-plan.js";
import { pointSegmentDistance, totalTurn } from "../../src/maps/curve.js";
import { ROAD_MARGIN } from "../../src/maps/frontage.js";
import { planFiles } from "../../src/maps/plan-files.js";
import type { MapPlan } from "../../src/maps/plan.js";

function read(relative: string): string {
  return readFileSync(fileURLToPath(new URL(`../../${relative}`, import.meta.url)), "utf8");
}

export function describePlan(plan: MapPlan): void {
  const built = buildPlan(plan);
  const { layout, net } = built;
  const files = planFiles(plan);
  const nodes = new Map(layout.nodes.map((n) => [n.id, n]));
  const segments = layout.roads.map((road) => ({ road, a: nodes.get(road.fromNodeId)!, b: nodes.get(road.toNodeId)! }));

  describe(`${plan.id}: written files`, () => {
    it("map file equals the build (run `npm run make-map` when it differs)", () => {
      expect(read(`maps/${plan.id}.map.json`)).toBe(files.mapText);
    });

    it("ground picture equals the build (run `npm run make-map` when it differs)", () => {
      expect(read(`assets/${plan.id}-ground.svg`)).toBe(files.groundSvg);
    });

    it("ground picture has the world's size over the picture scale", () => {
      const width = plan.world.width / plan.picture.scale;
      const height = plan.world.height / plan.picture.scale;
      expect(Number.isInteger(width) && Number.isInteger(height)).toBe(true);
      expect(files.groundSvg.startsWith(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${plan.world.width} ${plan.world.height}">`)).toBe(true);
      expect(layout.backgroundPicture).toEqual({ ref: plan.picture.ref, scale: plan.picture.scale, opacity: 1 });
    });
  });

  describe(`${plan.id}: in the engine`, () => {
    const engine = new Engine();
    const result = engine.loadMap(files.mapText);

    it("loads without errors and no road is cut by water or hills", () => {
      expect("errors" in result ? result.errors : []).toEqual([]);
      expect(engine.getBlockedRoads()).toEqual([]);
    });

    it("has a depot and a route from it to every other place", () => {
      const depot = layout.places.find((p) => p.id === "depot");
      expect(depot).toBeDefined();
      if (depot === undefined) return;
      expect(engine.feedPosition({ x: depot.x, y: depot.y, headingDegrees: 0 }, 0)).toBeUndefined();
      expect(layout.places.length).toBeGreaterThanOrEqual(8);
      for (const place of layout.places) {
        if (place.id === "depot") continue;
        expect(engine.setDestination({ placeId: place.id }), `place ${place.id}`).toHaveProperty("parts");
      }
    });
  });

  describe(`${plan.id}: roads`, () => {
    it("every piece is at least 4 units long and lies in the world", () => {
      for (const { road, a, b } of segments) {
        expect(Math.hypot(b.x - a.x, b.y - a.y), road.id).toBeGreaterThanOrEqual(4);
        for (const p of [a, b]) {
          expect(p.x >= 0 && p.x <= plan.world.width && p.y >= 0 && p.y <= plan.world.height, road.id).toBe(true);
        }
      }
    });

    it("two pieces meet only at a shared node", () => {
      const crossings: string[] = [];
      for (let i = 0; i < segments.length; i += 1) {
        const p = segments[i]!;
        for (let j = i + 1; j < segments.length; j += 1) {
          const q = segments[j]!;
          const ids = new Set([p.road.fromNodeId, p.road.toNodeId, q.road.fromNodeId, q.road.toNodeId]);
          if (ids.size < 4) continue;
          if (Math.max(p.a.x, p.b.x) < Math.min(q.a.x, q.b.x) || Math.max(q.a.x, q.b.x) < Math.min(p.a.x, p.b.x)) continue;
          if (Math.max(p.a.y, p.b.y) < Math.min(q.a.y, q.b.y) || Math.max(q.a.y, q.b.y) < Math.min(p.a.y, p.b.y)) continue;
          const d1 = (q.b.x - q.a.x) * (p.a.y - q.a.y) - (q.b.y - q.a.y) * (p.a.x - q.a.x);
          const d2 = (q.b.x - q.a.x) * (p.b.y - q.a.y) - (q.b.y - q.a.y) * (p.b.x - q.a.x);
          const d3 = (p.b.x - p.a.x) * (q.a.y - p.a.y) - (p.b.y - p.a.y) * (q.a.x - p.a.x);
          const d4 = (p.b.x - p.a.x) * (q.b.y - p.a.y) - (p.b.y - p.a.y) * (q.b.x - p.a.x);
          if (d1 * d2 < 0 && d3 * d4 < 0) crossings.push(`${p.road.id} x ${q.road.id}`);
        }
      }
      expect(crossings).toEqual([]);
    });

    it("a street turns less than 30 degrees from one piece to the next", () => {
      for (const chain of net.chains) {
        for (let i = 2; i < chain.points.length; i += 1) {
          const turn = totalTurn([chain.points[i - 2]!, chain.points[i - 1]!, chain.points[i]!]);
          expect(turn, `${chain.id} at piece ${i}`).toBeLessThan(30);
        }
      }
    });

    it("every place stands beside a road, within 16 units of its middle", () => {
      for (const place of layout.places) {
        const nearest = Math.min(...segments.map((s) => pointSegmentDistance(place, s.a, s.b)));
        expect(nearest, place.id).toBeLessThanOrEqual(16);
        expect(nearest, place.id).toBeGreaterThanOrEqual(8);
      }
    });
  });

  describe(`${plan.id}: buildings`, () => {
    const parts = layout.props.filter((p) => p.kind !== "tree") as BuildingPart[];

    it("stand clear of every road", () => {
      for (const part of parts) {
        const reach = Math.hypot(part.width, part.height) / 2 + 12;
        for (const { road, a, b } of segments) {
          if (Math.min(a.x, b.x) > part.x + reach || Math.max(a.x, b.x) < part.x - reach) continue;
          if (Math.min(a.y, b.y) > part.y + reach || Math.max(a.y, b.y) < part.y - reach) continue;
          expect(partSegmentDistance(part, a, b), `${part.id} and ${road.id}`).toBeGreaterThanOrEqual(road.width / 2 + ROAD_MARGIN - 0.2);
        }
      }
    });

    it("have unique ids, as do all props", () => {
      expect(new Set(layout.props.map((p) => p.id)).size).toBe(layout.props.length);
    });
  });
}
