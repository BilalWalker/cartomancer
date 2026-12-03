import { describe, expect, it } from "vitest";

import { PLACE_COLORS, buildPlan } from "../src/maps/build-plan.js";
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

  it("draws a centre line on the highway and on no other road", () => {
    const lined = layout.roads.filter((r) => r.centerLine !== undefined);
    expect(lined.length).toBeGreaterThan(30);
    expect(lined.every((r) => r.width === 16 && r.id.startsWith("hw-"))).toBe(true);
    expect(layout.roads.filter((r) => r.width === 16).every((r) => r.centerLine !== undefined)).toBe(true);
  });

  it("colours its buildings by district: cool in the centre, pastel houses at the edge", () => {
    // The generated buildings; the hand-placed landmarks are checked on their own.
    const parts = layout.props.filter((p) => /^b\d+-\d+$/.test(p.id));
    expect(parts.every((p) => typeof p.color === "string" && typeof p.sideColor === "string" && p.color !== p.sideColor)).toBe(true);
    const coloursOf = (list: typeof parts): Set<string> => new Set(list.map((p) => p.color as string));
    const centre = coloursOf(parts.filter((p) => Math.hypot(p.x - 1130, p.y - 770) < 200));
    const edge = coloursOf(parts.filter((p) => Math.hypot(p.x - 1130, p.y - 770) > 650 && Math.hypot(p.x - 1700, p.y - 930) > 200));
    expect(centre.size).toBeGreaterThanOrEqual(3);
    expect(edge.size).toBeGreaterThanOrEqual(3);
    expect([...centre].filter((c) => edge.has(c))).toEqual([]);
    // The two parts of one building share its colours.
    const byBuilding = new Map<string, Set<string>>();
    for (const part of parts) {
      const key = part.id.replace(/-\d+$/, "");
      byBuilding.set(key, (byBuilding.get(key) ?? new Set()).add(part.color as string));
    }
    expect([...byBuilding.values()].every((set) => set.size === 1)).toBe(true);
  });

  it("gives every place the icon of its category and that category's colour", () => {
    for (const place of layout.places) {
      expect(place.icon, place.id).toBe(place.category);
      expect(place.color, place.id).toBe(PLACE_COLORS[place.category]);
    }
    expect(new Set(layout.places.map((p) => p.icon))).toEqual(new Set(["depot", "food", "shop", "park", "civic"]));
  });

  it("has its landmarks: stadium, port with containers, lighthouse, tower and pavilion", () => {
    const marks = layout.props.filter((p) => p.kind === "building" && !/^b\d+-\d+$/.test(p.id));
    const count = (prefix: string): number => marks.filter((p) => p.id.startsWith(prefix + "-")).length;
    expect(count("stadium")).toBe(4);
    expect(count("port")).toBe(4 + 18);
    expect(count("lighthouse")).toBe(2);
    expect(count("tower")).toBe(2);
    expect(count("pavilion")).toBe(1);
    expect(marks.every((p) => typeof p.color === "string" && typeof p.sideColor === "string")).toBe(true);
    // The harbour tower is the tallest block of the town centre; only the lighthouse comes near it.
    expect(Math.max(...marks.filter((p) => p.id.startsWith("tower-")).map((p) => p.blockHeight ?? 0))).toBe(40);
    const areas = layout.groundAreas ?? [];
    for (const id of ["stadium", "port", "lighthouse", "tower"]) expect(areas.some((g) => g.id.startsWith(id + "-area-")), id).toBe(true);
    expect(areas.filter((g) => g.id.startsWith("shoal-")).length).toBe(2 * (harbourPlan.shoals?.length ?? 0));
    // No generated building stands inside a landmark's circle.
    const generated = layout.props.filter((p) => /^b\d+-\d+$/.test(p.id));
    for (const mark of harbourPlan.landmarks ?? []) {
      for (const part of generated) {
        const reach = Math.hypot(part.width, part.height) / 2;
        expect(Math.hypot(part.x - mark.x, part.y - mark.y) + reach, part.id + " " + mark.id).toBeGreaterThanOrEqual(mark.r);
      }
    }
  });

  it("lines its main streets with trees and gives every lot its ground", () => {
    const areas = layout.groundAreas ?? [];
    expect(areas.filter((g) => g.id.startsWith("street-tree-")).length).toBeGreaterThan(100);
    const count = (prefix: string): number => areas.filter((g) => g.id.startsWith(prefix)).length;
    expect(count("yard-")).toBeGreaterThan(150);
    expect(count("pad-")).toBeGreaterThan(150);
    expect(count("carpark-")).toBeGreaterThan(10);
    expect(count("green-")).toBeGreaterThan(5);
  });

  it("is tall in the centre and low at the edge", () => {
    // The generated buildings; the hand-placed landmarks are checked on their own.
    const parts = layout.props.filter((p) => /^b\d+-\d+$/.test(p.id));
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
