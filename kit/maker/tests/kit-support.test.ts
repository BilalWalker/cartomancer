// Kit support points K1 to K3 of the design: what the maker relies on from the Engine.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { Engine } from "@kit/index.js";

const style = { colors: {}, lineStyles: {} };

function mapText(overrides: Record<string, unknown> = {}): string {
  return JSON.stringify({
    formatVersion: 1,
    nodes: [
      { id: "n1", x: 0, y: 0 },
      { id: "n2", x: 100, y: 0 },
      { id: "n3", x: 200, y: 0 },
      { id: "n4", x: 200, y: 100 },
      { id: "n5", x: 1000, y: 1000 },
      { id: "n6", x: 1100, y: 1000 },
    ],
    roads: [
      { id: "r1", fromNodeId: "n1", toNodeId: "n2", width: 10, kind: "main" },
      { id: "r2", fromNodeId: "n2", toNodeId: "n3", width: 10, kind: "main" },
      { id: "r3", fromNodeId: "n3", toNodeId: "n4", width: 10, kind: "side" },
      { id: "r4", fromNodeId: "n5", toNodeId: "n6", width: 10, kind: "side" },
    ],
    places: [
      { id: "p1", name: "Start", category: "home", x: 0, y: 0 },
      { id: "p2", name: "Middle", category: "shop", x: 100, y: 0 },
      { id: "p3", name: "Far", category: "shop", x: 1100, y: 1000 },
    ],
    blockedAreas: [],
    props: [],
    style,
    ...overrides,
  });
}

const wall = (id: string, x: number, y: number) => ({
  id,
  kind: "wall",
  polygon: [
    { x: x - 10, y: y - 20 },
    { x: x + 10, y: y - 20 },
    { x: x + 10, y: y + 20 },
    { x: x - 10, y: y + 20 },
  ],
});

describe("K1: loadMap reports every error and every left-out road", () => {
  it("lists the errors of different sections together, not only the first", () => {
    const text = mapText({
      roads: [{ id: "r1", fromNodeId: "n1", toNodeId: "nowhere", width: 10, kind: "main" }],
      places: [{ id: "p1", name: "Start", category: "home", x: "left", y: 0 }],
    });
    const result = new Engine().loadMap(text);
    expect("errors" in result).toBe(true);
    if ("errors" in result) {
      expect(result.errors.length).toBeGreaterThanOrEqual(2);
      for (const error of result.errors) expect(error.message.length).toBeGreaterThan(0);
    }
  });

  it("lists every missing required field", () => {
    const parsed = JSON.parse(mapText()) as Record<string, unknown>;
    delete parsed["places"];
    delete parsed["props"];
    const result = new Engine().loadMap(JSON.stringify(parsed));
    expect("errors" in result).toBe(true);
    if ("errors" in result) {
      const fields = result.errors.map((error) => error.field);
      expect(fields).toContain("places");
      expect(fields).toContain("props");
    }
  });

  it("gives one blocked-road notice for each left-out road", () => {
    const text = mapText({ blockedAreas: [wall("a1", 150, 0), wall("a2", 200, 50)] });
    const engine = new Engine();
    const result = engine.loadMap(text);
    expect("map" in result).toBe(true);
    if ("map" in result) {
      expect(result.notices.map((notice) => notice.roadId).sort()).toEqual(["r2", "r3"]);
      for (const notice of result.notices) expect(notice.message.length).toBeGreaterThan(0);
      expect(result.map.usableRoadIds.has("r1")).toBe(true);
      expect(result.map.usableRoadIds.has("r2")).toBe(false);
    }
    expect(engine.getBlockedRoads().map((entry) => entry.roadId).sort()).toEqual(["r2", "r3"]);
  });
});

describe("K2: getMap keeps the fields of the shipped map files", () => {
  const files = [
    "../../../apps/city-run/maps/city.map.json",
    "../../../apps/room-finder/maps/clinic.map.json",
  ];
  for (const relative of files) {
    it(`keeps every file field of ${relative.split("/").pop()}`, () => {
      const text = readFileSync(fileURLToPath(new URL(relative, import.meta.url)), "utf8");
      const engine = new Engine();
      const result = engine.loadMap(text);
      expect("map" in result).toBe(true);
      const map = engine.getMap();
      expect(map).toBeDefined();
      const { usableRoadIds: _usable, blockedRoads: _blocked, ...fileFields } = map!;
      expect(fileFields).toEqual(JSON.parse(text));
    });
  }
});

describe("K3: setDestination to a place after feedPosition", () => {
  function loaded(): Engine {
    const engine = new Engine();
    expect("map" in engine.loadMap(mapText())).toBe(true);
    return engine;
  }

  it("gives a route from a place's coordinates", () => {
    const engine = loaded();
    expect(engine.feedPosition({ x: 0, y: 0, headingDegrees: 0 }, 0)).toBeUndefined();
    const result = engine.setDestination({ placeId: "p2" });
    expect("parts" in result).toBe(true);
  });

  it("gives a route or a message when the position is off any road", () => {
    const engine = loaded();
    expect(engine.feedPosition({ x: 50, y: 400, headingDegrees: 0 }, 0)).toBeUndefined();
    const result = engine.setDestination({ placeId: "p2" });
    expect("parts" in result || ("message" in result && result.message.length > 0)).toBe(true);
  });

  it("gives a NoWayResult with a message when the place is in a separate part", () => {
    const engine = loaded();
    engine.feedPosition({ x: 0, y: 0, headingDegrees: 0 }, 0);
    const result = engine.setDestination({ placeId: "p3" });
    expect("parts" in result).toBe(false);
    expect("reason" in result && result.message.length > 0).toBe(true);
    expect(engine.getRoute()).toBeUndefined();
    expect(engine.getLastNoWayResult()?.message.length).toBeGreaterThan(0);
  });
});
