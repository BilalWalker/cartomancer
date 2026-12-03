/// <reference types="vite/client" />
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { Engine } from "../src/engine.js";
import { isNoUsableRoad, snapToRoad } from "../src/index.js";

// Files are read as raw text through Vite's glob import (no Node types needed).
const rawFiles = import.meta.glob(
  [
    "../docs/map-file-format.md",
    "../docs/api.md",
    "../src/index.ts",
    "../src/engine.ts",
    "../src/map-loader.ts",
    "../src/map-loader-checks.ts",
  ],
  { query: "?raw", import: "default", eager: true },
) as Record<string, string>;

describe("map file format doc", () => {
  const read = (path: string) => rawFiles[path] as string;
  const doc = read("../docs/map-file-format.md");

  it("mentions every field name the loader reads", () => {
    const listed = [
      "formatVersion", "nodes", "roads", "places", "blockedAreas", "props",
      "backgroundPicture", "style", "id", "x", "y", "fromNodeId", "toNodeId",
      "width", "kind", "oneWay", "name", "category", "polygon", "height",
      "rotationDegrees", "blockHeight", "ref", "scale", "opacity", "colors", "lineStyles",
      "dash",
    ];
    const scanned = new Set<string>();
    for (const file of ["../src/map-loader.ts", "../src/map-loader-checks.ts"]) {
      for (const match of read(file).matchAll(/\["(\w+)"\]/g)) {
        scanned.add(match[1] as string);
      }
    }
    for (const name of [...listed, ...scanned]) {
      expect(doc, `field ${name}`).toContain(`\`${name}\``);
    }
  });

  it("states the supported version and the screen convention", () => {
    expect(doc).toContain("Screen_Convention");
    expect(doc).toContain("`1`");
  });
});

describe("API reference doc", () => {
  const read = (path: string) => rawFiles[path] as string;
  const doc = read("../docs/api.md");

  it("has one entry for every export of src/index.ts and no others", () => {
    const names = new Set<string>();
    const source = read("../src/index.ts");
    for (const match of source.matchAll(/export\s+(?:type\s+)?\{([^}]*)\}/g)) {
      for (const part of (match[1] as string).split(",")) {
        const name = part.trim();
        if (name) names.add(name);
      }
    }
    const entries = [...doc.matchAll(/^### `(\w+)`\s*$/gm)].map((m) => m[1] as string);
    expect(new Set(entries).size, "duplicate entries").toBe(entries.length);
    expect([...entries].sort()).toEqual([...names].sort());
  });

  it("exports and documents snapToRoad, isNoUsableRoad and NoUsableRoadResult", () => {
    const source = read("../src/index.ts");
    for (const name of ["snapToRoad", "isNoUsableRoad", "NoUsableRoadResult"]) {
      expect(source, `export ${name}`).toContain(name);
      expect(doc, `entry ${name}`).toContain(`### \`${name}\``);
    }
  });

  it("documents every public Engine method", () => {
    const engineSource = read("../src/engine.ts");
    const methods = [...engineSource.matchAll(/^ {2}(\w+)\(.*\{$/gm)].map((m) => m[1] as string);
    expect(methods).toContain("configure");
    for (const method of methods) {
      if (method === "constructor") continue;
      expect(doc, `method ${method}`).toContain(`\`${method}(`);
    }
  });
});

const nodes = [
  { id: "a", x: 0, y: 0 },
  { id: "b", x: 100, y: 0 },
  { id: "c", x: 0, y: 50 },
  { id: "d", x: 100, y: 50 },
];

const road = (id: string, fromNodeId: string, toNodeId: string) => ({
  id,
  fromNodeId,
  toNodeId,
  width: 6,
  kind: "main" as const,
});

const lake = {
  id: "lake",
  kind: "water" as const,
  polygon: [
    { x: 40, y: -10 },
    { x: 60, y: -10 },
    { x: 60, y: 10 },
    { x: 40, y: 10 },
  ],
};

function mapText(blockedAreas: unknown[], placeName = "Bank"): string {
  return JSON.stringify({
    formatVersion: 1,
    nodes,
    roads: [road("r1", "a", "b"), road("r2", "c", "d")],
    places: [{ id: "p1", name: placeName, category: "shop", x: 0, y: 50 }],
    blockedAreas,
    props: [],
    style: { colors: {}, lineStyles: {} },
  });
}

describe("Engine.loadMap", () => {
  it("returns the map with its notices on success", () => {
    const result = new Engine().loadMap(mapText([lake]));
    expect("map" in result).toBe(true);
    if ("map" in result) expect(result.notices).toHaveLength(1);
  });

  it("returns errors for bad text and keeps the previous map", () => {
    const engine = new Engine();
    engine.loadMap(mapText([lake]));
    const result = engine.loadMap("not json");
    expect("errors" in result).toBe(true);
    expect(engine.getPlaces()[0]?.name).toBe("Bank");
    expect(engine.getBlockedRoads()).toHaveLength(1);
  });

  it("replaces the previous map on a good second load", () => {
    const engine = new Engine();
    engine.loadMap(mapText([lake]));
    engine.loadMap(mapText([], "Library"));
    expect(engine.getPlaces()[0]?.name).toBe("Library");
    expect(engine.getBlockedRoads()).toEqual([]);
  });
});

describe("Engine.getPlaces", () => {
  it("is empty before a map is loaded", () => {
    expect(new Engine().getPlaces()).toEqual([]);
  });

  it("lists places with name and category", () => {
    const engine = new Engine();
    engine.loadMap(mapText([]));
    expect(engine.getPlaces()).toEqual([
      { id: "p1", name: "Bank", category: "shop", x: 0, y: 50 },
    ]);
  });
});

describe("Engine.getMap", () => {
  it("is undefined before a map is loaded", () => {
    expect(new Engine().getMap()).toBeUndefined();
  });

  it("returns the loaded map", () => {
    const engine = new Engine();
    engine.loadMap(mapText([lake]));
    const map = engine.getMap();
    expect(map?.roads).toHaveLength(2);
    expect(map?.places[0]?.name).toBe("Bank");
    expect(map?.usableRoadIds.has("r2")).toBe(true);
    expect(map?.blockedRoads).toEqual([{ roadId: "r1", blockedAreaId: "lake" }]);
  });

  it("returns a copy: editing it does not change the engine", () => {
    const engine = engineAt(joinedMapText(), 0, 0);
    const map = engine.getMap();
    if (!map) throw new Error("map expected");
    map.places[0]!.name = "Changed";
    map.roads.length = 0;
    map.usableRoadIds.clear();
    map.nodes.push({ id: "z", x: 1, y: 1 });
    expect(engine.getPlaces()[0]?.name).toBe("Bank");
    const again = engine.getMap();
    expect(again).not.toBe(map);
    expect(again?.roads).toHaveLength(3);
    expect(again?.usableRoadIds.size).toBe(3);
    expect(again?.nodes).toHaveLength(4);
    const route = engine.setDestination({ placeId: "p1" });
    expect("parts" in route).toBe(true);
  });
});

describe("Engine.getPosition", () => {
  it("is undefined before a position is fed", () => {
    const engine = new Engine();
    expect(engine.getPosition()).toBeUndefined();
    engine.loadMap(mapText([]));
    expect(engine.getPosition()).toBeUndefined();
  });

  it("returns the last position fed, with its heading", () => {
    const engine = engineAt(joinedMapText(), 3, 4);
    expect(engine.getPosition()).toEqual({ x: 3, y: 4, headingDegrees: 0 });
    engine.feedPosition({ x: 7, y: 8, headingDegrees: 90 }, 10);
    expect(engine.getPosition()).toEqual({ x: 7, y: 8, headingDegrees: 90 });
  });

  it("keeps the last good position when a bad one is rejected", () => {
    const engine = engineAt(joinedMapText(), 3, 4);
    expect(engine.feedPosition({ x: Number.NaN, y: 1, headingDegrees: 0 }, 5)).toBeDefined();
    expect(engine.getPosition()).toEqual({ x: 3, y: 4, headingDegrees: 0 });
  });

  it("returns a copy: editing it does not change the engine", () => {
    const engine = engineAt(joinedMapText(), 3, 4);
    const copy = engine.getPosition();
    if (!copy) throw new Error("position expected");
    copy.x = 99;
    expect(engine.getPosition()?.x).toBe(3);
  });

  it("is forgotten when a new map is loaded", () => {
    const engine = engineAt(joinedMapText(), 3, 4);
    engine.loadMap(mapText([]));
    expect(engine.getPosition()).toBeUndefined();
  });
});

describe("snapToRoad from the public surface", () => {
  it("snaps a point to the nearest usable road of getMap()", () => {
    const map = engineAt(joinedMapText(), 0, 0).getMap();
    if (!map) throw new Error("map expected");
    const snapped = snapToRoad(map, { x: 40, y: 12 });
    expect(isNoUsableRoad(snapped)).toBe(false);
    if (!isNoUsableRoad(snapped)) {
      expect(snapped.roadId).toBe("r1");
      expect(snapped.x).toBeCloseTo(40);
      expect(snapped.y).toBeCloseTo(0);
    }
  });

  it("answers plainly when the map has no usable road", () => {
    const engine = new Engine();
    engine.loadMap(
      JSON.stringify({
        formatVersion: 1,
        nodes,
        roads: [],
        places: [],
        blockedAreas: [],
        props: [],
        style: { colors: {}, lineStyles: {} },
      }),
    );
    const map = engine.getMap();
    if (!map) throw new Error("map expected");
    const result = snapToRoad(map, { x: 1, y: 1 });
    expect(isNoUsableRoad(result)).toBe(true);
    if (isNoUsableRoad(result)) expect(result.reason).toBe("no-usable-road");
  });
});

describe("Engine.getBlockedRoads", () => {
  it("is empty before a map is loaded", () => {
    expect(new Engine().getBlockedRoads()).toEqual([]);
  });

  it("lists a blocked road with its notice", () => {
    const engine = new Engine();
    engine.loadMap(mapText([lake]));
    const blocked = engine.getBlockedRoads();
    expect(blocked).toHaveLength(1);
    expect(blocked[0]?.roadId).toBe("r1");
    expect(blocked[0]?.notices).toHaveLength(1);
    expect(blocked[0]?.notices[0]?.message).toContain("lake");
  });

  it("is empty for a map with no blocked roads", () => {
    const engine = new Engine();
    engine.loadMap(mapText([]));
    expect(engine.getBlockedRoads()).toEqual([]);
  });
});

function engineAt(text: string, x: number, y: number): Engine {
  const engine = new Engine();
  engine.loadMap(text);
  engine.feedPosition({ x, y, headingDegrees: 0 }, 0);
  return engine;
}

function joinedMapText(): string {
  return JSON.stringify({
    formatVersion: 1,
    nodes,
    roads: [road("r1", "a", "b"), road("r2", "c", "d"), road("r3", "a", "c")],
    places: [{ id: "p1", name: "Bank", category: "shop", x: 0, y: 50 }],
    blockedAreas: [],
    props: [],
    style: { colors: {}, lineStyles: {} },
  });
}

describe("Engine destination", () => {
  it("returns and stores a route with its length for a place", () => {
    const engine = engineAt(joinedMapText(), 0, 0);
    const result = engine.setDestination({ placeId: "p1" });
    expect("parts" in result).toBe(true);
    if ("parts" in result) expect(result.lengthWorldUnits).toBeCloseTo(50);
    expect(engine.getRoute()).toBe(result);
    expect(engine.getRemainingRoute()).toBe(result);
    expect(engine.getLastNoWayResult()).toBeUndefined();
  });

  it("routes to a clicked point", () => {
    const engine = engineAt(joinedMapText(), 0, 0);
    const result = engine.setDestination({ point: { x: 100, y: 3 } });
    expect("parts" in result).toBe(true);
    if ("parts" in result) expect(result.lengthWorldUnits).toBeCloseTo(100);
  });

  it("returns and stores a No_Way_Result when the parts are separate", () => {
    const engine = engineAt(mapText([]), 0, 0);
    const result = engine.setDestination({ placeId: "p1" });
    expect("reason" in result && result.reason).toBe("separate-parts");
    expect(engine.getRoute()).toBeUndefined();
    expect(engine.getRemainingRoute()).toBeUndefined();
    expect(engine.getLastNoWayResult()).toBe(result);
  });

  it("answers an unknown place id with a No_Way_Result naming it", () => {
    const engine = engineAt(joinedMapText(), 0, 0);
    const result = engine.setDestination({ placeId: "nowhere" });
    expect("reason" in result && result.reason).toBe("missing-place");
    expect("message" in result && result.message).toContain("nowhere");
    expect(engine.getLastNoWayResult()).toBe(result);
  });

  it("a later good destination clears the earlier No_Way_Result", () => {
    const engine = engineAt(joinedMapText(), 0, 0);
    engine.setDestination({ placeId: "nowhere" });
    engine.setDestination({ placeId: "p1" });
    expect(engine.getLastNoWayResult()).toBeUndefined();
    expect(engine.getRoute()).toBeDefined();
  });

  it("a later bad destination replaces the earlier route", () => {
    const engine = engineAt(joinedMapText(), 0, 0);
    engine.setDestination({ placeId: "p1" });
    engine.setDestination({ placeId: "nowhere" });
    expect(engine.getRoute()).toBeUndefined();
  });

  it("clearDestination removes the route and the No_Way_Result", () => {
    const engine = engineAt(joinedMapText(), 0, 0);
    engine.setDestination({ placeId: "p1" });
    engine.clearDestination();
    expect(engine.getRoute()).toBeUndefined();
    expect(engine.getRemainingRoute()).toBeUndefined();
    engine.setDestination({ placeId: "nowhere" });
    engine.clearDestination();
    expect(engine.getLastNoWayResult()).toBeUndefined();
  });

  it("returns an error and keeps the state for bad input or no map", () => {
    expect("message" in new Engine().setDestination({ placeId: "p1" })).toBe(true);
    const engine = engineAt(joinedMapText(), 0, 0);
    const route = engine.setDestination({ placeId: "p1" });
    const bad = engine.setDestination({ point: { x: Number.NaN, y: 0 } });
    expect("message" in bad && "reason" in bad).toBe(false);
    expect("message" in bad).toBe(true);
    expect(engine.getRoute()).toBe(route);
  });

  it("asks for a position when none is known", () => {
    const engine = new Engine();
    engine.loadMap(joinedMapText());
    const result = engine.setDestination({ placeId: "p1" });
    expect("message" in result && "parts" in result).toBe(false);
    expect(engine.getRoute()).toBeUndefined();
  });
});

describe("Engine.feedPosition", () => {
  const at = (x: number, y: number) => ({ x, y, headingDegrees: 0 });

  it("returns the plain no-map error before a map is loaded", () => {
    const result = new Engine().feedPosition(at(0, 0), 0);
    expect(result?.message).toBe("No map is loaded yet. Load a map first.");
  });

  it("trims the route as the position moves along it", () => {
    const engine = engineAt(joinedMapText(), 0, 0);
    engine.setDestination({ point: { x: 100, y: 3 } });
    expect(engine.feedPosition(at(40, 0), 10)).toBeUndefined();
    expect(engine.getRemainingRoute()?.lengthWorldUnits).toBeCloseTo(60);
    engine.feedPosition(at(70, 0), 20);
    expect(engine.getRemainingRoute()?.lengthWorldUnits).toBeCloseTo(30);
    expect(engine.getRoute()?.lengthWorldUnits).toBeCloseTo(100);
  });

  it("uses a caller-supplied search window", () => {
    // One way, shaped like a U with its legs 12 apart: along y 0 to (300, 0), down, and back along y 12.
    const uText = JSON.stringify({
      formatVersion: 1,
      nodes: [
        { id: "a", x: 0, y: 0 },
        { id: "b", x: 300, y: 0 },
        { id: "c", x: 300, y: 12 },
        { id: "d", x: 0, y: 12 },
      ],
      roads: [road("r1", "a", "b"), road("r2", "b", "c"), road("r3", "c", "d")],
      places: [{ id: "p1", name: "Bank", category: "shop", x: 0, y: 12 }],
      blockedAreas: [],
      props: [],
      style: { colors: {}, lineStyles: {} },
    });
    // The player is on the first leg, a little nearer the last leg than the first.
    const narrow = engineAt(uText, 0, 0);
    narrow.setDestination({ placeId: "p1" });
    narrow.feedPosition(at(50, 7), 10);
    // The last leg is 512 further along the route, beyond the search window of 100: the first leg is followed.
    expect(narrow.getRemainingRoute()?.lengthWorldUnits).toBeCloseTo(562);

    const wide = engineAt(uText, 0, 0);
    expect(wide.configure({ searchWindow: 1000 })).toBeUndefined();
    wide.setDestination({ placeId: "p1" });
    wide.feedPosition(at(50, 7), 10);
    // A window that holds the whole route takes the nearest point of all of it: on the last leg.
    expect(wide.getRemainingRoute()?.lengthWorldUnits).toBeCloseTo(50);
  });

  it("stores the position for a later destination without a route", () => {
    const engine = engineAt(joinedMapText(), 0, 0);
    engine.feedPosition(at(0, 50), 5);
    const result = engine.setDestination({ point: { x: 100, y: 50 } });
    expect("parts" in result && result.lengthWorldUnits).toBeCloseTo(100);
  });

  it("rejects bad input and keeps the state", () => {
    const engine = engineAt(joinedMapText(), 0, 0);
    engine.setDestination({ point: { x: 100, y: 3 } });
    expect(engine.feedPosition(at(Number.NaN, 0), 1)?.message).toContain("position.x");
    expect(engine.feedPosition(at(1, 0), Number.POSITIVE_INFINITY)?.message).toContain("timestampMs");
    expect(engine.getRemainingRoute()).toBe(engine.getRoute());
  });
});

describe("Engine.configure", () => {
  it("rejects bad options and changes nothing", () => {
    const engine = new Engine();
    expect(engine.configure({ searchWindow: -1 })?.message).toContain("searchWindow");
    expect(engine.configure({ rerouteMargin: 5, arrivalRadius: Number.NaN })?.message).toContain("arrivalRadius");
    expect(engine.configure({})).toBeUndefined();
  });
});

describe("Engine guidance", () => {
  const at = (x: number, y: number) => ({ x, y, headingDegrees: 90 });

  it("reports distance left and a sentence for a route in progress", () => {
    const engine = engineAt(joinedMapText(), 0, 0);
    engine.setDestination({ placeId: "p1" });
    engine.feedPosition(at(0, 0), 1);
    const guidance = engine.getGuidance();
    expect(guidance.active).toBe(true);
    expect(guidance.arrived).toBe(false);
    expect(guidance.distanceLeftWorldUnits).toBeCloseTo(50);
    expect(engine.getGuidanceSentence()).not.toBe("There is no route.");
    expect(engine.getGuidanceSentence()).toContain("50");
  });

  it("says the player has arrived and names the place", () => {
    const engine = engineAt(joinedMapText(), 0, 0);
    engine.setDestination({ placeId: "p1" });
    engine.feedPosition(at(0, 48), 1);
    expect(engine.getGuidance().arrived).toBe(true);
    expect(engine.getGuidanceSentence()).toBe("You have arrived: Bank.");
  });

  it("says there is no route, with the reason, when none was found", () => {
    const engine = engineAt(mapText([]), 0, 0);
    expect(engine.getGuidance()).toEqual({ active: false });
    expect(engine.getGuidanceSentence()).toBe("There is no route.");
    const result = engine.setDestination({ placeId: "p1" });
    expect(engine.getGuidance().active).toBe(false);
    const message = "message" in result ? result.message : "";
    expect(engine.getGuidanceSentence()).toBe(`There is no route. ${message}`);
  });
});

describe("Engine rerouting", () => {
  const at = (x: number, y: number) => ({ x, y, headingDegrees: 0 });

  it("finds a new route from the player after the delay beyond the margin", () => {
    const engine = engineAt(joinedMapText(), 0, 0);
    engine.setDestination({ point: { x: 100, y: 3 } });
    const first = engine.getRoute();
    engine.feedPosition(at(60, 50), 100);
    expect(engine.getRoute()).toBe(first);
    engine.feedPosition(at(60, 50), 1099);
    expect(engine.getRoute()).toBe(first);
    engine.feedPosition(at(60, 50), 1100);
    const next = engine.getRoute();
    expect(next).not.toBe(first);
    expect(next?.parts[0]?.start).toMatchObject({ x: 60, y: 50 });
    expect(engine.getRemainingRoute()).toBe(next);
    expect(engine.getLastNoWayResult()).toBeUndefined();
  });

  it("does not reroute on a short wobble off the road", () => {
    const engine = engineAt(joinedMapText(), 0, 0);
    engine.setDestination({ point: { x: 100, y: 3 } });
    const first = engine.getRoute();
    engine.feedPosition(at(30, 40), 100);
    engine.feedPosition(at(30, 40), 900);
    engine.feedPosition(at(40, 0), 950);
    engine.feedPosition(at(30, 40), 1000);
    engine.feedPosition(at(30, 40), 1900);
    expect(engine.getRoute()).toBe(first);
  });

  it("clears the route and keeps the reason when a reroute finds no way", () => {
    const engine = engineAt(mapText([]), 0, 0);
    engine.setDestination({ point: { x: 100, y: 3 } });
    expect(engine.getRoute()).toBeDefined();
    engine.feedPosition(at(60, 50), 100);
    engine.feedPosition(at(60, 50), 1100);
    expect(engine.getRoute()).toBeUndefined();
    expect(engine.getRemainingRoute()).toBeUndefined();
    expect(engine.getLastNoWayResult()).toBeDefined();
    expect(engine.getGuidanceSentence()).toBe(`There is no route. ${engine.getLastNoWayResult()?.message}`);
  });

  it("uses the configured delay", () => {
    const engine = engineAt(joinedMapText(), 0, 0);
    engine.configure({ rerouteDelayMs: 200 });
    engine.setDestination({ point: { x: 100, y: 3 } });
    const first = engine.getRoute();
    engine.feedPosition(at(60, 50), 100);
    engine.feedPosition(at(60, 50), 300);
    expect(engine.getRoute()).not.toBe(first);
  });
});

describe("Engine input guards", () => {
  const bad = (value: unknown) => value as never;

  it("loadMap rejects non-text input and keeps the loaded map", () => {
    const engine = engineAt(joinedMapText(), 0, 0);
    for (const value of [undefined, null, 5, Number.NaN, {}, []]) {
      const result = engine.loadMap(bad(value));
      expect("errors" in result && result.errors[0]?.message).toContain("text");
    }
    expect(engine.getPlaces()).toHaveLength(1);
  });

  it("setDestination rejects wrong types, NaN and Infinity and keeps state", () => {
    const engine = engineAt(joinedMapText(), 0, 0);
    const route = engine.setDestination({ placeId: "p1" });
    const inputs = [
      undefined,
      null,
      "p1",
      7,
      {},
      { placeId: 5 },
      { point: null },
      { point: { x: Number.NaN, y: 0 } },
      { point: { x: 0, y: Number.POSITIVE_INFINITY } },
      { point: { x: "1", y: 0 } },
    ];
    for (const value of inputs) {
      const result = engine.setDestination(bad(value));
      expect("message" in result && "field" in result).toBe(true);
      expect(engine.getRoute()).toBe(route);
    }
  });

  it("feedPosition rejects wrong types, NaN and Infinity and keeps state", () => {
    const engine = engineAt(joinedMapText(), 0, 0);
    engine.setDestination({ placeId: "p1" });
    const remaining = engine.getRemainingRoute();
    const inputs: [unknown, unknown][] = [
      [undefined, 0],
      [null, 0],
      ["x", 0],
      [{ x: Number.NaN, y: 0, headingDegrees: 0 }, 0],
      [{ x: 0, y: Number.POSITIVE_INFINITY, headingDegrees: 0 }, 0],
      [{ x: 0, y: 0, headingDegrees: Number.NaN }, 0],
      [{ x: "0", y: 0, headingDegrees: 0 }, 0],
      [{ x: 0, y: 0, headingDegrees: 0 }, Number.NaN],
      [{ x: 0, y: 0, headingDegrees: 0 }, "1"],
    ];
    for (const [position, time] of inputs) {
      expect(engine.feedPosition(bad(position), bad(time))).toBeDefined();
      expect(engine.getRemainingRoute()).toBe(remaining);
    }
  });

  it("configure rejects wrong types, NaN and Infinity", () => {
    const engine = new Engine();
    for (const value of [undefined, null, 5, "a"]) {
      expect(engine.configure(bad(value))?.message).toContain("options");
    }
    expect(engine.configure(bad({ rerouteMargin: Number.POSITIVE_INFINITY }))?.message).toContain("rerouteMargin");
    expect(engine.configure(bad({ searchWindow: "5" }))?.message).toContain("searchWindow");
  });
});

// Feature: engine-core, Property 27: The API rejects malformed input without changing state
// **Validates: Requirements 18.8**
describe("Property 27: malformed input leaves state unchanged", () => {
  const junk = fc.constantFrom<unknown>(
    undefined,
    null,
    "text",
    7,
    true,
    Number.NaN,
    Number.POSITIVE_INFINITY,
    Number.NEGATIVE_INFINITY,
    [],
    [1, 2],
  );
  const badNumber = fc.constantFrom<unknown>(
    Number.NaN,
    Number.POSITIVE_INFINITY,
    Number.NEGATIVE_INFINITY,
    "5",
    undefined,
    null,
    true,
    {},
  );
  const notObject = fc.constantFrom<unknown>(undefined, null, "p1", 7, true, Number.NaN);

  type Call = { method: string; name: string; run: (engine: Engine) => string | undefined };
  const errorText = (value: unknown): string | undefined => {
    if (typeof value !== "object" || value === null) return undefined;
    if ("errors" in value) return (value as { errors: { message: string }[] }).errors[0]?.message;
    if ("message" in value && !("parts" in value)) return (value as { message: string }).message;
    return undefined;
  };

  const loadCall = junk.map<Call>((value) => ({
    method: "loadMap",
    name: "text",
    run: (engine) => errorText(engine.loadMap(value as never)),
  }));
  const destinationCall = fc
    .oneof(
      notObject.map((value) => ({ value, name: "destination" })),
      junk
        .filter((value) => typeof value !== "string")
        .map((value) => ({ value: { placeId: value }, name: "placeId" })),
      fc
        .tuple(badNumber, fc.boolean())
        .map(([value, inX]) => ({ value: { point: inX ? { x: value, y: 0 } : { x: 0, y: value } }, name: "point" })),
      notObject.map((value) => ({ value: { point: value }, name: "point" })),
    )
    .map<Call>(({ value, name }) => ({
      method: "setDestination",
      name,
      run: (engine) => errorText(engine.setDestination(value as never)),
    }));
  const feedCall = fc
    .oneof(
      notObject.map((value) => ({ position: value, time: 0 as unknown, name: "position" })),
      badNumber.map((value) => ({ position: { x: value, y: 0, headingDegrees: 0 }, time: 0, name: "position.x" })),
      badNumber.map((value) => ({ position: { x: 0, y: value, headingDegrees: 0 }, time: 0, name: "position.y" })),
      badNumber.map((value) => ({
        position: { x: 0, y: 0, headingDegrees: value },
        time: 0,
        name: "position.headingDegrees",
      })),
      badNumber.map((value) => ({ position: { x: 0, y: 0, headingDegrees: 0 }, time: value, name: "timestampMs" })),
    )
    .map<Call>(({ position, time, name }) => ({
      method: "feedPosition",
      name,
      run: (engine) => errorText(engine.feedPosition(position as never, time as never)),
    }));
  const configureCall = fc
    .oneof(
      notObject.map((value) => ({ value, name: "options" })),
      fc
        .tuple(fc.constantFrom("searchWindow", "rerouteMargin", "rerouteDelayMs", "arrivalRadius"), badNumber)
        .filter(([, value]) => value !== undefined)
        .map(([key, value]) => ({ value: { [key]: value }, name: key })),
    )
    .map<Call>(({ value, name }) => ({
      method: "configure",
      name,
      run: (engine) => errorText(engine.configure(value as never)),
    }));

  const snapshot = (engine: Engine): string =>
    JSON.stringify({
      route: engine.getRoute() ?? null,
      remaining: engine.getRemainingRoute() ?? null,
      guidance: engine.getGuidance(),
      sentence: engine.getGuidanceSentence(),
      noWay: engine.getLastNoWayResult() ?? null,
      places: engine.getPlaces(),
      blocked: engine.getBlockedRoads(),
    });

  it("returns an error naming the input and leaves route, guidance and map unchanged", () => {
    const seen = new Set<string>();
    fc.assert(
      fc.property(fc.oneof(loadCall, destinationCall, feedCall, configureCall), (call) => {
        const engine = engineAt(joinedMapText(), 0, 0);
        const route = engine.setDestination({ placeId: "p1" });
        expect("parts" in route).toBe(true);
        engine.feedPosition({ x: 0, y: 10, headingDegrees: 90 }, 100);
        const before = snapshot(engine);
        const routeBefore = engine.getRoute();
        const remainingBefore = engine.getRemainingRoute();

        const message = call.run(engine);

        seen.add(call.method);
        expect(message).toBeDefined();
        expect(message).toContain(call.name);
        expect(snapshot(engine)).toBe(before);
        expect(engine.getRoute()).toBe(routeBefore);
        expect(engine.getRemainingRoute()).toBe(remainingBefore);
        expect(routeBefore).toBeDefined();
        expect(engine.getPlaces()).toHaveLength(1);
      }),
      { numRuns: 200 },
    );
    expect([...seen].sort()).toEqual(["configure", "feedPosition", "loadMap", "setDestination"]);
  });
});

describe("Engine.getMapVersion in the public surface", () => {
  it("is a documented public Engine method that returns a whole number", () => {
    const engine = new Engine();
    expect(typeof engine.getMapVersion).toBe("function");
    expect(Number.isInteger(engine.getMapVersion())).toBe(true);
    expect(rawFiles["../docs/api.md"]).toContain("`getMapVersion()`");
  });
});
