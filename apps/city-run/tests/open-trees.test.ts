// Trees in the open country of a plan that asks for them: along the field
// edges and on their own in the meadows, clear of every road and building.

import { describe, expect, it } from "vitest";

import { buildPlan } from "../src/maps/build-plan.js";
import { countryPlan } from "../src/maps/country-plan.js";
import { harbourPlan } from "../src/maps/harbour-plan.js";
import { pointSegmentDistance } from "../src/maps/curve.js";

describe("open-country trees", () => {
  const built = buildPlan(countryPlan);
  const props = built.layout.props;
  const hedge = props.filter((p) => p.id.startsWith("hedge-"));
  const lone = props.filter((p) => p.id.startsWith("lone-"));

  it("puts trees along the field edges and on their own in the valley", () => {
    expect(countryPlan.openTrees).toBeDefined();
    expect(hedge.length).toBeGreaterThan(100);
    expect(lone).toHaveLength(countryPlan.openTrees!.lone);
    for (const t of [...hedge, ...lone]) expect(t.kind).toBe("tree");
  });

  it("keeps every one clear of the roads and the buildings", () => {
    const buildings = props.filter((p) => p.kind === "house" || p.kind === "building");
    for (const t of [...hedge, ...lone]) {
      for (const chain of built.net.chains) {
        for (let i = 1; i < chain.points.length; i += 1) {
          expect(pointSegmentDistance(t, chain.points[i - 1]!, chain.points[i]!)).toBeGreaterThan(chain.width / 2);
        }
      }
      for (const b of buildings) expect(Math.hypot(t.x - b.x, t.y - b.y)).toBeGreaterThan(Math.max(b.width, b.height) / 2);
    }
  });

  it("gives a plan without the setting none", () => {
    expect(harbourPlan.openTrees).toBeUndefined();
    expect(buildPlan(harbourPlan).layout.props.some((p) => p.id.startsWith("hedge-") || p.id.startsWith("lone-"))).toBe(false);
  });
});
