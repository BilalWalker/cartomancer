// Farmyards beside the fields of a plan that asks: a yard next to every
// n-th field, a barn, a shed and a store inside it, clear of every road.

import { describe, expect, it } from "vitest";

import { buildPlan, FARMYARD_SIZE } from "../src/maps/build-plan.js";
import { countryPlan } from "../src/maps/country-plan.js";
import { pointInPolygon, pointSegmentDistance } from "../src/maps/curve.js";
import { harbourPlan } from "../src/maps/harbour-plan.js";

describe("farmyards", () => {
  const built = buildPlan(countryPlan);
  const farm = countryPlan.farmyards!;
  const props = built.layout.props;

  it("puts a yard beside each asked-for field, drawn in the palette's farmyard colour", () => {
    const asked = countryPlan.fields.filter((_, i) => i % farm.every === 0).length;
    expect(built.farmyards.length).toBeGreaterThan(0);
    expect(built.farmyards.length).toBeLessThanOrEqual(asked);
    const areas = (built.layout.groundAreas ?? []).filter((a) => a.id.startsWith("farmyard-"));
    expect(areas).toHaveLength(built.farmyards.length);
    for (const area of areas) expect(area.color).toBe(countryPlan.palette.ground.farmyard);
    for (const yard of built.farmyards) {
      const side = (i: number): number => Math.hypot(yard[(i + 1) % 4]!.x - yard[i]!.x, yard[(i + 1) % 4]!.y - yard[i]!.y);
      expect(side(0)).toBeCloseTo(FARMYARD_SIZE[0], 0);
      expect(side(1)).toBeCloseTo(FARMYARD_SIZE[1], 0);
    }
  });

  it("stands a barn (a house, for its pitched roof), a shed and a store inside each yard, in the plan's colours", () => {
    for (const [suffix, kind, look] of [
      ["barn", "house", farm.barn],
      ["shed", "building", farm.shed],
      ["store", "building", farm.store],
    ] as const) {
      const parts = props.filter((p) => p.id.startsWith("farm-") && p.id.endsWith(`-${suffix}`));
      expect(parts).toHaveLength(built.farmyards.length);
      for (const p of parts) {
        expect(p.kind).toBe(kind);
        expect([p.color, p.sideColor]).toEqual([look.roof, look.walls]);
        expect(built.farmyards.some((yard) => pointInPolygon(p, yard)), p.id).toBe(true);
      }
    }
  });

  it("keeps every yard clear of the roads, and no tree stands in one", () => {
    for (const yard of built.farmyards) {
      for (const corner of yard) {
        for (const chain of built.net.chains) {
          for (let i = 1; i < chain.points.length; i += 1) {
            expect(pointSegmentDistance(corner, chain.points[i - 1]!, chain.points[i]!)).toBeGreaterThan(chain.width / 2);
          }
        }
      }
      for (const tree of props.filter((p) => p.kind === "tree")) expect(pointInPolygon(tree, yard), tree.id).toBe(false);
    }
  });

  it("gives a plan without the setting none", () => {
    const harbour = buildPlan(harbourPlan);
    expect(harbour.farmyards).toEqual([]);
    expect(harbour.layout.props.some((p) => p.id.startsWith("farm-"))).toBe(false);
  });
});
