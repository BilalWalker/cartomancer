// The valley's hamlets: each small district on an empty stretch of road
// gets a few cottages, so a drive passes something every little while.

import { describe, expect, it } from "vitest";

import { buildPlan } from "../src/maps/build-plan.js";
import { countryPlan } from "../src/maps/country-plan.js";

describe("Highmoor valley's hamlets", () => {
  const props = buildPlan(countryPlan).layout.props;
  const houses = props.filter((p) => p.kind === "house" || p.kind === "building");
  // The hamlets are the districts of radius 60 or less after the villages.
  const hamlets = countryPlan.districts.slice(7);

  it("has six hamlets, each with at least three buildings inside it", () => {
    expect(hamlets).toHaveLength(6);
    for (const h of hamlets) {
      const inside = houses.filter((p) => Math.hypot(p.x - h.x, p.y - h.y) <= h.r);
      expect(inside.length, `hamlet at ${h.x}, ${h.y}`).toBeGreaterThanOrEqual(3);
    }
  });

  it("builds them as cottages: houses with pitched roofs, lower than the village's tallest", () => {
    for (const h of hamlets) {
      expect(h.profile.houses).toBe(true);
      expect(h.profile.height[1]).toBeLessThanOrEqual(7);
    }
  });
});
