// Confirms, against the real clinic.map.json, the engine support points 1 to 3
// listed in docs/engine-support.md. Property 2 here is an example check on the
// shipped map, not a generated property.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { Engine } from "@kit/index.js";
import type { NoWayResult, Route } from "@kit/index.js";
import { ENTRANCE_ID } from "../src/map/clinic-layout.js";

const clinicText = readFileSync(new URL("../maps/clinic.map.json", import.meta.url), "utf8");

function isRoute(value: unknown): value is Route {
  return typeof value === "object" && value !== null && "parts" in value;
}

function isNoWay(value: unknown): value is NoWayResult {
  return typeof value === "object" && value !== null && "reason" in value && "message" in value;
}

function engineFor(text: string, at: { x: number; y: number }): Engine {
  const engine = new Engine();
  const loaded = engine.loadMap(text);
  expect("errors" in loaded).toBe(false);
  engine.feedPosition({ x: at.x, y: at.y, headingDegrees: 0 }, 0);
  return engine;
}

interface MapJson {
  nodes: { id: string; x: number; y: number }[];
  roads: Record<string, unknown>[];
  places: { id: string; name: string; category: string; x: number; y: number }[];
  style: { colors: Record<string, string>; lineStyles: Record<string, unknown> };
}

const clinic = JSON.parse(clinicText) as MapJson;
const entrance = clinic.places.find((p) => p.id === ENTRANCE_ID)!;

describe("engine support point 1: corridor style", () => {
  it("writes road.corridor into the shipped map style", () => {
    expect(clinic.style.colors["road.corridor"]).toMatch(/^#[0-9a-fA-F]{6}$/);
    expect(clinic.roads.every((r) => r["kind"] === "corridor")).toBe(true);
  });

  it("is accepted by the engine with that style", () => {
    const engine = new Engine();
    expect("errors" in engine.loadMap(clinicText)).toBe(false);
  });
});

describe("engine support point 2: Property 2, every Room reachable from the entrance", () => {
  it("gives a route from the entrance to every Room by place id", () => {
    const engine = engineFor(clinicText, entrance);
    for (const place of clinic.places) {
      const result = engine.setDestination({ placeId: place.id });
      expect(isRoute(result), `route to ${place.name}`).toBe(true);
      if (isRoute(result)) {
        expect(result.parts.length).toBeGreaterThanOrEqual(0);
        expect(result.lengthWorldUnits).toBeGreaterThanOrEqual(0);
      }
    }
  });

  it("accepts a clicked point as a destination", () => {
    const engine = engineFor(clinicText, entrance);
    const result = engine.setDestination({ point: { x: 200, y: 105 } });
    expect(isRoute(result)).toBe(true);
  });
});

describe("engine support point 3: blocked roads and no-way results", () => {
  it("gives a NoWayResult with a reason and a plain message for an unreachable Room", () => {
    const copy: MapJson = JSON.parse(clinicText) as MapJson;
    copy.nodes.push({ id: "island-a", x: 20, y: 20 }, { id: "island-b", x: 60, y: 20 });
    copy.roads.push({
      id: "island-road",
      fromNodeId: "island-a",
      toNodeId: "island-b",
      width: 6,
      kind: "corridor",
    });
    copy.places.push({ id: "island-room", name: "Island Room", category: "exam", x: 40, y: 20 });
    const engine = engineFor(JSON.stringify(copy), entrance);
    const result = engine.setDestination({ placeId: "island-room" });
    expect(isRoute(result)).toBe(false);
    expect(isNoWay(result)).toBe(true);
    if (isNoWay(result)) {
      expect(result.reason).toBe("separate-parts");
      expect(result.message.length).toBeGreaterThan(0);
      expect(result.message).not.toMatch(/undefined|\[object/);
    }
    expect(engine.getRoute()).toBeUndefined();
  });

  it("lists the corridor crossed by the wall and routes around it", () => {
    const engine = engineFor(clinicText, { x: 700, y: 500 });
    const blocked = engine.getBlockedRoads();
    expect(blocked.map((b) => b.roadId)).toEqual(["c-e-se"]);
    expect(blocked[0]!.notices.length).toBeGreaterThan(0);
    const result = engine.setDestination({ point: { x: 700, y: 300 } });
    expect(isRoute(result)).toBe(true);
    if (isRoute(result)) {
      expect(result.parts.some((part) => part.roadId === "c-e-se")).toBe(false);
      // The direct corridor is 200 long; going round is longer.
      expect(result.lengthWorldUnits).toBeGreaterThan(200);
    }
  });
});
