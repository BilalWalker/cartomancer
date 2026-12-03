import { describe, expect, it } from "vitest";
import { Engine } from "@kit/index.js";

import { buildMap } from "../src/map-builder.js";
import { buildPlan } from "../src/maps/build-plan.js";
import { pointInPolygon } from "../src/maps/curve.js";
import { planMapText } from "../src/maps/plan-files.js";
import { grown } from "../src/maps/plan-ground.js";
import { blobOutline, mainland, type MapPlan } from "../src/maps/plan.js";
import { palette } from "../src/palette.js";

const GROUND: Record<string, string> = {
  ...palette.ground,
  wood: "#a9c48f",
  woodLight: "#b6cf9c",
  woodDark: "#98b67f",
  fieldA: "#dfd9a0",
  fieldB: "#cfdc9f",
  fieldLine: "#c3c98a",
  rockFoot: "#b5ad98",
  rock: "#c4bdaa",
  rockLight: "#d6d0c0",
  snow: "#f1eee6",
  water: "#8fc1d6",
  bank: "#ecdcb0",
  verge: "#c3d4ae",
  boat: "#fbf7ec",
  boatAlt: "#e3b98f",
};

/** A small inland plan: one road over a river, a lake, a hill, a wood and a village. */
const PLAN: MapPlan = {
  id: "fixture",
  name: "Fixture",
  world: { width: 800, height: 600 },
  seed: 3,
  palette: { ...palette, ground: GROUND },
  beach: 0,
  lands: [],
  streets: [
    { id: "road", kind: "main", width: 10, points: [[60, 300], [400, 280], [740, 310]] },
    { id: "lane", kind: "side", width: 7, points: [[200, 290], [210, 120]] },
  ],
  places: [
    { id: "depot", name: "Depot", category: "depot", x: 150, y: 330 },
    { id: "mill", name: "Mill", category: "shop", x: 600, y: 250 },
  ],
  districts: [{ x: 200, y: 280, r: 150, profile: { lot: [14, 20], depth: [12, 16], height: [5, 8], gap: [4, 8], setback: 4, skip: 0, split: 0, houses: true } }],
  parks: [],
  woods: [{ id: "wood", x: 620, y: 470, r: 60 }],
  trees: 12,
  rivers: [{ id: "river", width: 18, points: [[430, 20], [460, 200], [440, 400], [470, 580]] }],
  lakes: [{ id: "lake", points: [[90, 480], [160, 460], [200, 520], [130, 560]] }],
  hills: [{ id: "hill", points: [[560, 60], [700, 70], [720, 170], [600, 190]] }],
  fields: [{ x: 320, y: 450, w: 90, h: 60, turn: 12 }],
  jetties: [],
};

describe("buildPlan", () => {
  const built = buildPlan(PLAN);
  const { layout } = built;

  it("uses the whole world as land when the plan has no shore", () => {
    expect(mainland(PLAN)).toEqual([
      { x: 0, y: 0 },
      { x: 800, y: 0 },
      { x: 800, y: 600 },
      { x: 0, y: 600 },
    ]);
  });

  it("leaves the river open under the bridge, so the road is not cut", () => {
    expect(built.rivers[0]!.bridges).toHaveLength(1);
    const bands = layout.blockedAreas.filter((a) => a.id.startsWith("river-"));
    expect(bands).toHaveLength(2);
    const bridge = built.rivers[0]!.bridges[0]!;
    for (const band of bands) expect(pointInPolygon(bridge, band.polygon)).toBe(false);
    const engine = new Engine();
    expect(engine.loadMap(JSON.stringify(buildMap(layout, PLAN.palette)))).not.toHaveProperty("errors");
    expect(engine.getBlockedRoads()).toEqual([]);
    expect(engine.feedPosition({ x: layout.places[0]!.x, y: layout.places[0]!.y, headingDegrees: 0 }, 0)).toBeUndefined();
    expect(engine.setDestination({ placeId: "mill" })).toHaveProperty("parts");
  });

  it("makes the lake water and the hill a mountain", () => {
    expect(layout.blockedAreas.find((a) => a.id === "lake")?.kind).toBe("water");
    expect(layout.blockedAreas.find((a) => a.id === "hill")?.kind).toBe("mountain");
  });

  it("moves each place to the roadside, on the side it was written", () => {
    const depot = layout.places.find((p) => p.id === "depot")!;
    const mill = layout.places.find((p) => p.id === "mill")!;
    expect(depot.y).toBeGreaterThan(300);
    expect(mill.y).toBeLessThan(300);
    expect(Math.abs(depot.x - 150)).toBeLessThan(10);
  });

  it("builds houses only in the district and trees only in the wood", () => {
    const houses = layout.props.filter((p) => p.kind === "house");
    const trees = layout.props.filter((p) => /^tree-\d+$/.test(p.id));
    // The main road is lined with trees inside the district, at its kerb.
    // They are ground shapes, not props.
    const kerb = built.streetTrees;
    expect(kerb.length).toBeGreaterThan(2);
    for (const tree of kerb) {
      expect(Math.hypot(tree.x - 200, tree.y - 280)).toBeLessThan(160);
      expect(Math.abs(tree.y - 290)).toBeLessThan(16);
    }
    expect((layout.groundAreas ?? []).filter((g) => g.id.startsWith("street-tree-"))).toHaveLength(kerb.length);
    expect(houses.length).toBeGreaterThan(8);
    expect(layout.props.length).toBe(houses.length + trees.length);
    expect(houses.every((p) => Math.hypot(p.x - 200, p.y - 280) < 190)).toBe(true);
    expect(trees).toHaveLength(12);
    const wood = blobOutline(PLAN.woods[0]!, 18);
    expect(trees.every((p) => pointInPolygon(p, wood))).toBe(true);
  });

  it("makes ground areas for the bridge deck, the field, the hill and the river, and is the same every time", () => {
    const areas = layout.groundAreas ?? [];
    const colourOf = (id: string): string | undefined => areas.find((g) => g.id === id)?.color;
    expect(colourOf("bridge-0-0")).toBe(GROUND.pier);
    expect(colourOf("field-0")).toBe(GROUND.fieldA);
    expect(colourOf("hill-0-top")).toBe(GROUND.snow);
    expect(colourOf("river-0")).toBe(GROUND.water);
    expect(colourOf("lake-0")).toBe(GROUND.water);
    expect(areas.some((g) => g.color === GROUND.sea)).toBe(false);
    expect(layout.backgroundPicture).toBeUndefined();
    // The river's bank lies under its water, and the bridge deck on both.
    const order = (id: string): number => areas.findIndex((g) => g.id === id);
    expect(order("river-0-bank")).toBeLessThan(order("river-0"));
    expect(order("river-0")).toBeLessThan(order("bridge-0-0"));
    expect(planMapText(PLAN)).toBe(planMapText(PLAN));
  });

  it("moves an outline outward or inward by the same distance everywhere", () => {
    const square = [
      { x: 0, y: 0 },
      { x: 100, y: 0 },
      { x: 100, y: 100 },
      { x: 0, y: 100 },
    ];
    const out = grown(square, 10);
    const inward = grown(square, -10);
    for (const p of out) expect(p.x < 0 || p.x > 100).toBe(true);
    for (const p of inward) expect(p.x > 0 && p.x < 100 && p.y > 0 && p.y < 100).toBe(true);
    expect(grown([...square].reverse(), 10).every((p) => p.x < 0 || p.x > 100)).toBe(true);
  });
});
