// Shaped towers: some tall buildings of a plan that asks become stepped
// towers, spire towers or towers on a podium, the same every build.

import { describe, expect, it } from "vitest";

import type { PropData } from "@kit/index.js";
import { buildPlan, shapeTowers, TOWER_MIN_HEIGHT, TOWER_MIN_SIDE } from "../src/maps/build-plan.js";
import { countryPlan } from "../src/maps/country-plan.js";
import { kingsmerePlan } from "../src/maps/kingsmere-plan.js";

const tall = (id: string): PropData => ({ id, kind: "building", x: 0, y: 0, width: 30, height: 24, rotationDegrees: 0, blockHeight: 40 });

describe("shaped towers", () => {
  it("shapes only buildings tall and wide enough, and keeps the total height near the building's own", () => {
    const parts = Array.from({ length: 60 }, (_, i) => tall(`b-${i}`));
    const low = { ...tall("low"), blockHeight: TOWER_MIN_HEIGHT - 1 };
    const thin = { ...tall("thin"), width: TOWER_MIN_SIDE - 1 };
    shapeTowers([...parts, low, thin]);
    expect(low.shape).toBeUndefined();
    expect(thin.shape).toBeUndefined();
    const shaped = parts.filter((p) => p.shape !== undefined);
    expect(shaped.length).toBeGreaterThan(20);
    expect(shaped.length).toBeLessThan(60);
    expect(shaped.some((p) => p.shape!.roof === "spire")).toBe(true);
    for (const p of shaped) {
      const total = p.blockHeight! + (p.shape!.tiers ?? []).reduce((sum, t) => sum + t.height, 0);
      expect(total).toBeGreaterThan(30);
      expect(total).toBeLessThan(50);
      for (const t of p.shape!.tiers ?? []) expect(t.inset * 2).toBeLessThan(Math.min(p.width, p.height));
    }
  });

  it("is the same every time for the same ids", () => {
    const a = Array.from({ length: 20 }, (_, i) => tall(`b-${i}`));
    const b = Array.from({ length: 20 }, (_, i) => tall(`b-${i}`));
    shapeTowers(a);
    shapeTowers(b);
    expect(a).toEqual(b);
  });

  it("gives Kingsmere shaped towers and the valley none", () => {
    expect(buildPlan(kingsmerePlan).layout.props.some((p) => p.shape?.roof === "spire")).toBe(true);
    expect(countryPlan.towers).toBeUndefined();
    expect(buildPlan(countryPlan).layout.props.some((p) => p.shape !== undefined)).toBe(false);
  });
});
