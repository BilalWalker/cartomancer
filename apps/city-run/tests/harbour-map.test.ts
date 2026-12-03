import { describe, expect, it } from "vitest";

import { buildPlan } from "../src/maps/build-plan.js";
import { pointInPolygon } from "../src/maps/curve.js";
import { harbourPlan } from "../src/maps/harbour-plan.js";
import { mainland } from "../src/maps/plan.js";
import { describePlan } from "./helpers/plan-checks.js";

describePlan(harbourPlan);

describe("harbour: the town", () => {
  const { layout } = buildPlan(harbourPlan);
  const land = mainland(harbourPlan);

  it("is an island: every road node and every place is on the mainland", () => {
    for (const node of layout.nodes) expect(pointInPolygon(node, land), node.id).toBe(true);
    for (const place of layout.places) expect(pointInPolygon(place, land), place.id).toBe(true);
  });

  it("has a highway wider than its main streets, and footpaths", () => {
    const widths = new Set(layout.roads.filter((r) => r.kind === "main").map((r) => r.width));
    expect([...widths].sort((a, b) => a - b)).toEqual([10, 16]);
    expect(layout.roads.some((r) => r.kind === "footpath")).toBe(true);
  });

  it("is tall in the centre and low at the edge", () => {
    const parts = layout.props.filter((p) => p.kind !== "tree");
    const height = (p: (typeof parts)[number]): number => p.blockHeight ?? 0;
    const centre = parts.filter((p) => Math.hypot(p.x - 1130, p.y - 770) < 250);
    // The edge: far from the centre and outside the small marina quarter.
    const edge = parts.filter((p) => Math.hypot(p.x - 1130, p.y - 770) > 600 && Math.hypot(p.x - 1700, p.y - 930) > 200);
    const mean = (list: typeof parts): number => list.reduce((sum, p) => sum + height(p), 0) / list.length;
    expect(centre.length).toBeGreaterThan(100);
    expect(edge.length).toBeGreaterThan(100);
    expect(mean(centre)).toBeGreaterThan(2 * mean(edge));
    expect(edge.every((p) => p.kind === "house")).toBe(true);
    expect(parts.length).toBeGreaterThan(600);
  });
});
