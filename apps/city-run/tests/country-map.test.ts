import { describe, expect, it } from "vitest";

import { buildPlan } from "../src/maps/build-plan.js";
import { pointInPolygon } from "../src/maps/curve.js";
import { countryPlan } from "../src/maps/country-plan.js";
import { mainland } from "../src/maps/plan.js";
import { describePlan } from "./helpers/plan-checks.js";

describePlan(countryPlan);

describe("country: the valley", () => {
  const built = buildPlan(countryPlan);
  const { layout } = built;

  it("is inland: the land is the whole world and the ground is meadow", () => {
    expect(mainland(countryPlan)).toHaveLength(4);
    expect(countryPlan.palette.colors.ground).toBe(countryPlan.palette.ground.grass);
  });

  it("has three hills, a lake and a river in bands between its bridges", () => {
    expect(layout.blockedAreas.filter((a) => a.kind === "mountain")).toHaveLength(3);
    expect(layout.blockedAreas.some((a) => a.id === "lake" && a.kind === "water")).toBe(true);
    const bridges = built.rivers[0]!.bridges;
    expect(bridges.length).toBeGreaterThanOrEqual(3);
    expect(layout.blockedAreas.filter((a) => a.id.startsWith("river-"))).toHaveLength(bridges.length + 1);
  });

  it("keeps every road node, place and prop out of the water and off the hills", () => {
    for (const area of layout.blockedAreas) {
      for (const node of layout.nodes) expect(pointInPolygon(node, area.polygon), `${node.id} in ${area.id}`).toBe(false);
      for (const place of layout.places) expect(pointInPolygon(place, area.polygon), `${place.id} in ${area.id}`).toBe(false);
      for (const prop of layout.props) expect(pointInPolygon(prop, area.polygon), `${prop.id} in ${area.id}`).toBe(false);
    }
  });

  it("has winding trails, lanes and one main road, and only small buildings", () => {
    const kinds = new Set(layout.roads.map((r) => r.kind));
    expect([...kinds].sort()).toEqual(["footpath", "main", "side"]);
    expect(layout.roads.filter((r) => r.kind === "footpath").length).toBeGreaterThan(60);
    // The generated buildings; the barn, the tents and the lookout are hand-placed.
    const parts = layout.props.filter((p) => /^b\d+-\d+$/.test(p.id));
    expect(parts.length).toBeGreaterThan(100);
    expect(parts.every((p) => (p.blockHeight ?? 0) <= 14)).toBe(true);
    expect(layout.props.filter((p) => /^tree-\d+$/.test(p.id))).toHaveLength(countryPlan.trees);
    expect(layout.props.filter((p) => p.id.startsWith("orchard-tree-"))).toHaveLength(36);
    expect(layout.props.filter((p) => p.id.startsWith("camp-")).length).toBe(5);
    expect(layout.blockedAreas.some((a) => a.id === "tarn" && a.kind === "water")).toBe(true);
  });

  it("has a place at the end of the pass and places on the trails", () => {
    const pass = layout.places.find((p) => p.id === "stone-pass")!;
    expect(pass.y).toBeLessThan(260);
    const camp = layout.places.find((p) => p.id === "east-wood-camp")!;
    expect(Math.hypot(camp.x - 1980, camp.y - 1010)).toBeLessThan(40);
  });
});
