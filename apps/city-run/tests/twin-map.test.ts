import { describe, expect, it } from "vitest";
import { Engine } from "@kit/index.js";

import { makeDriveWorld, driveStep } from "../src/driving/world-step.js";
import { buildPlan } from "../src/maps/build-plan.js";
import { pointInPolygon } from "../src/maps/curve.js";
import { planMapText } from "../src/maps/plan-files.js";
import { landOutlines } from "../src/maps/plan.js";
import { twinPlan } from "../src/maps/twin-plan.js";
import { describePlan } from "./helpers/plan-checks.js";

describePlan(twinPlan);

describe("twin: two shores and their bridges", () => {
  const built = buildPlan(twinPlan);
  const { layout } = built;
  const lands = landOutlines(twinPlan);
  const [west, east, midway] = lands as [typeof lands[number], typeof lands[number], typeof lands[number]];
  const nodes = new Map(layout.nodes.map((n) => [n.id, n]));
  const dry = (p: { x: number; y: number }): boolean => lands.some((land) => pointInPolygon(p, land));

  it("has three built lands and roads on each of them", () => {
    expect(twinPlan.builtLands).toBe(3);
    for (const land of [west, east, midway]) {
      expect(layout.nodes.filter((n) => pointInPolygon(n, land)).length).toBeGreaterThan(10);
    }
    const houses = layout.props.filter((p) => /^b\d+-\d+$/.test(p.id));
    expect(houses.some((p) => pointInPolygon(p, west))).toBe(true);
    expect(houses.some((p) => pointInPolygon(p, east))).toBe(true);
    expect(houses.every((p) => dry(p))).toBe(true);
  });

  it("carries the highway and the island road over the water on decks with a shadow", () => {
    const wet = layout.nodes.filter((n) => !dry(n));
    expect(wet.length).toBeGreaterThan(8);
    expect(wet.every((n) => n.id.startsWith("hwa~") || n.id.startsWith("hop~"))).toBe(true);
    const areas = layout.groundAreas ?? [];
    const shadows = areas.filter((g) => /^sea-bridge-[a-z]+-\d+-shadow$/.test(g.id));
    expect(shadows).toHaveLength(3);
    expect(built.seaBridges).toHaveLength(3);
    // The long bridge spans more than 300 units of open water.
    const longest = Math.max(...shadows.map((d) => Math.max(...d.polygon.map((p) => p.x)) - Math.min(...d.polygon.map((p) => p.x))));
    expect(longest).toBeGreaterThan(300);
    // Every node over the water is raised; the deck is level in the middle and no node on land is raised.
    for (const node of wet) expect(node.elevation ?? 0, node.id).toBeGreaterThan(0);
    for (const node of layout.nodes.filter((n) => dry(n))) expect(node.elevation, node.id).toBeUndefined();
    expect(Math.max(...layout.nodes.map((n) => n.elevation ?? 0))).toBe(14);
  });

  it("routes from one shore to the other, and to the island", () => {
    const engine = new Engine();
    expect(engine.loadMap(planMapText(twinPlan))).not.toHaveProperty("errors");
    const depot = layout.places.find((p) => p.id === "depot")!;
    expect(pointInPolygon(depot, west)).toBe(true);
    engine.feedPosition({ x: depot.x, y: depot.y, headingDegrees: 0 }, 0);
    for (const id of ["far-shore-cafe", "midway", "sandy-end"]) {
      const place = layout.places.find((p) => p.id === id)!;
      expect(pointInPolygon(place, id === "midway" ? midway : east), id).toBe(true);
      expect(engine.setDestination({ placeId: id }), id).toHaveProperty("parts");
    }
  });

  it("has a four-leaf interchange: four leaves and four outer ramps that join both highways, on open ground", () => {
    for (let k = 0; k < 4; k += 1) {
      for (const kind of ["leaf", "ramp"]) {
        const pieces = layout.roads.filter((r) => r.id.startsWith(`${kind}-${k}-`));
        expect(pieces.length, `${kind}-${k}`).toBeGreaterThan(4);
        const ends = [pieces[0]!.fromNodeId, pieces[pieces.length - 1]!.toNodeId];
        // Each end is a junction, one on each highway.
        for (const end of ends) expect(end.startsWith("x"), `${kind}-${k} ${end}`).toBe(true);
        const touching = (prefix: string): boolean =>
          ends.some((end) => layout.roads.some((r) => r.id.startsWith(prefix) && (r.fromNodeId === end || r.toNodeId === end)));
        expect(touching("hwa-") && touching("hwb-"), `${kind}-${k}`).toBe(true);
      }
    }
    const hub = { x: 700, y: 560 };
    const houses = layout.props.filter((p) => /^b\d+-\d+$/.test(p.id));
    expect(houses.every((p) => Math.hypot(p.x - hub.x, p.y - hub.y) > 215)).toBe(true);
    expect(nodes.size).toBe(layout.nodes.length);
  });

  it("lets the car drive along a bridge but not off its side into the sea", () => {
    const engine = new Engine();
    engine.loadMap(planMapText(twinPlan));
    const world = makeDriveWorld(engine.getMap()!, west, [east, midway]);
    // A node in the middle of the long bridge, which runs nearly east to west there.
    const onBridge = layout.nodes.find((n) => n.id.startsWith("hwa~") && !dry(n) && n.x > 1280 && n.x < 1380)!;
    const gas = { throttle: true, brake: false, left: false, right: false };
    const travelled = [0, 90, 180, 270].map((headingDegrees) => {
      let car = { x: onBridge.x, y: onBridge.y, headingDegrees, speed: 0 };
      for (let i = 0; i < 240; i += 1) car = driveStep(world, car, gas, 1000 / 60);
      return { away: Math.hypot(car.x - onBridge.x, car.y - onBridge.y), speed: car.speed, car };
    });
    const along = travelled.filter((t) => t.away > 40);
    const across = travelled.filter((t) => t.away <= 10);
    // Two headings run along the deck; the other two are stopped at its edge, half the road's width out.
    expect(along).toHaveLength(2);
    expect(across).toHaveLength(2);
    for (const t of across) {
      expect(t.speed).toBe(0);
      expect(dry(t.car)).toBe(false);
    }
  });
});
