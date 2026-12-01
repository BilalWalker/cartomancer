// Confirms, against the real clinic.map.json, the engine support points 1 to 3
// listed in docs/engine-support.md. Property 2 here is an example check on the
// shipped map, not a generated property.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { Engine, asImageHandle, drawBackgroundPicture } from "@kit/index.js";
import type { EngineOptions, ImageEntry, NoWayResult, Route, ViewError, mountFullMap } from "@kit/index.js";
import { ENGINE_OPTIONS } from "../src/engine-options.js";
import { mountFloorView } from "../src/floor-view.js";
import { ENTRANCE_ID, FLOOR_PLAN_REF } from "../src/map/clinic-layout.js";
import { pictureMissing, viewError, viewNotice } from "../src/voice.js";

const clinicText = readFileSync(new URL("../maps/clinic.map.json", import.meta.url), "utf8");

function isRoute(value: unknown): value is Route {
  return typeof value === "object" && value !== null && "parts" in value;
}

function isNoWay(value: unknown): value is NoWayResult {
  return typeof value === "object" && value !== null && "reason" in value && "message" in value;
}

function engineFor(text: string, at: { x: number; y: number }, options?: Partial<EngineOptions>): Engine {
  const engine = new Engine(options);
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
    const result = engine.setDestination({ point: { x: 20, y: 10.5 } });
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
    const engine = engineFor(clinicText, { x: 54, y: 34 });
    const blocked = engine.getBlockedRoads();
    expect(blocked.map((b) => b.roadId)).toEqual(["c-e-se"]);
    expect(blocked[0]!.notices.length).toBeGreaterThan(0);
    const result = engine.setDestination({ point: { x: 54, y: 22 } });
    expect(isRoute(result)).toBe(true);
    if (isRoute(result)) {
      expect(result.parts.some((part) => part.roadId === "c-e-se")).toBe(false);
      // The direct corridor is 12 m long; going round is longer.
      expect(result.lengthWorldUnits).toBeGreaterThan(12);
    }
  });
});

// ---------------------------------------------------------------------------
// Second part: design table points 4 to 7 (task 4.6). Point 7 needs a real
// browser; it was "pending browser check" until task 7.3 confirmed it.
// ---------------------------------------------------------------------------

type MountFn = typeof mountFullMap;

interface FakeMount {
  mount: MountFn;
  calls: { canvas: unknown; engine: unknown; options: Record<string, unknown> }[];
  log: string[];
  handle: { fit(): undefined; resize(): undefined; destroy(): void };
  resizeCount: () => number;
  fitCount: () => number;
}

function fakeMount(log: string[], result?: ViewError): FakeMount {
  const calls: FakeMount["calls"] = [];
  let fits = 0;
  let resizes = 0;
  const handle = {
    fit: (): undefined => {
      fits += 1;
      log.push("fit");
      return undefined;
    },
    resize: (): undefined => {
      resizes += 1;
      log.push("resize");
      return undefined;
    },
    destroy: (): void => {},
  };
  const mount = ((canvas: unknown, engine: unknown, options: Record<string, unknown>) => {
    calls.push({ canvas, engine, options });
    log.push("mount");
    return result ?? handle;
  }) as unknown as MountFn;
  return { mount, calls, log, handle, resizeCount: () => resizes, fitCount: () => fits };
}

const fakeCanvas = { id: "canvas" } as unknown as HTMLCanvasElement;
const fakeLive = { id: "live" } as unknown as HTMLElement;
const pictureEntry: ImageEntry = { image: asImageHandle({ id: "picture" }), width: 1200, height: 900 };

describe("engine support point 5: mount options passed to mountFullMap", () => {
  it("decodes the picture first, mounts once with the listed options, fits, then watches resize", async () => {
    const log: string[] = [];
    const fake = fakeMount(log);
    const engine = engineFor(clinicText, entrance);
    const shown: string[] = [];
    let resizeCallback: (() => void) | undefined;
    const view = await mountFloorView({
      engine,
      canvas: fakeCanvas,
      liveRegion: fakeLive,
      loadPicture: async () => {
        log.push("decode");
        return pictureEntry;
      },
      show: (text) => shown.push(text),
      watchResize: (callback) => {
        log.push("watch");
        resizeCallback = callback;
      },
      mount: fake.mount,
    });
    expect(log).toEqual(["decode", "mount", "fit", "watch"]);
    expect(fake.calls).toHaveLength(1);
    const call = fake.calls[0]!;
    expect(call.canvas).toBe(fakeCanvas);
    expect(call.engine).toBe(engine);
    expect(call.options["playerMarker"]).toBe("arrow");
    expect(call.options["liveRegion"]).toBe(fakeLive);
    expect(typeof call.options["onNotice"]).toBe("function");
    expect(typeof call.options["onSelect"]).toBe("function");
    expect(call.options["images"]).toEqual({ [FLOOR_PLAN_REF]: pictureEntry });
    expect(view.pictureLoaded).toBe(true);
    expect(shown).toEqual([]);

    resizeCallback!();
    expect(fake.resizeCount()).toBe(1);
    // One fit at mount and one more for the resize (city-buildings requirement 15.2).
    expect(fake.fitCount()).toBe(2);
  });

  it("sends every kit notice through voice.viewNotice", async () => {
    const fake = fakeMount([]);
    const shown: string[] = [];
    await mountFloorView({
      engine: engineFor(clinicText, entrance),
      canvas: fakeCanvas,
      liveRegion: fakeLive,
      loadPicture: async () => pictureEntry,
      show: (text) => shown.push(text),
      watchResize: () => {},
      mount: fake.mount,
    });
    const onNotice = fake.calls[0]!.options["onNotice"] as (n: { message: string }) => void;
    onNotice({ message: "Zoom was kept inside its limit." });
    expect(shown).toEqual([viewNotice("Zoom was kept inside its limit.")]);
  });

  it("shows voice.viewError for a ViewError and returns no handle", async () => {
    const fake = fakeMount([], { message: "The canvas already has a view.", field: "canvas" });
    const shown: string[] = [];
    let watched = false;
    const view = await mountFloorView({
      engine: engineFor(clinicText, entrance),
      canvas: fakeCanvas,
      liveRegion: fakeLive,
      loadPicture: async () => pictureEntry,
      show: (text) => shown.push(text),
      watchResize: () => {
        watched = true;
      },
      mount: fake.mount,
    });
    expect(view.handle).toBeUndefined();
    expect(shown).toEqual([viewError("The canvas already has a view.")]);
    expect(watched).toBe(false);
  });
});

describe("engine support point 4: a missing floor plan picture", () => {
  it("shows voice.pictureMissing, still mounts, and the route still works", async () => {
    const fake = fakeMount([]);
    const engine = engineFor(clinicText, entrance);
    const shown: string[] = [];
    const view = await mountFloorView({
      engine,
      canvas: fakeCanvas,
      liveRegion: fakeLive,
      loadPicture: async () => {
        throw new Error("decode failed");
      },
      show: (text) => shown.push(text),
      watchResize: () => {},
      mount: fake.mount,
    });
    expect(shown).toEqual([pictureMissing()]);
    expect(view.pictureLoaded).toBe(false);
    expect(view.handle).toBeDefined();
    expect(fake.calls[0]!.options["images"]).toEqual({});
    const result = engine.setDestination({ placeId: "pharmacy" });
    expect(isRoute(result)).toBe(true);
  });

  it("the kit reports a notice naming the picture when the lookup has no entry", () => {
    const map = new Engine();
    expect("errors" in map.loadMap(clinicText)).toBe(false);
    const background = map.getMap()!.backgroundPicture;
    expect(background?.ref).toBe(FLOOR_PLAN_REF);
    const missing = (): { missing: undefined } => ({ missing: undefined });
    const region = { minX: 0, minY: 0, maxX: 60, maxY: 45 };
    const notices = drawBackgroundPicture({} as never, background, missing, region);
    expect(notices).toHaveLength(1);
    expect(notices[0]!.message).toContain(FLOOR_PLAN_REF);
    expect(notices[0]!.message).toContain("missing");
  });
});

describe("engine support point 6: guidance and options on the clinic map", () => {
  const pharmacyRoadPoint = { x: 43.5, y: 34 };

  /**
   * Walks from the door up to the south corridor and then east, in steps of
   * 1 m, and returns a function that keeps walking east to `x`.
   * The engine follows steps, not jumps.
   */
  function southCorridorWalker(engine: Engine): (x: number) => void {
    let t = 100;
    for (let y = 40; y >= 34; y -= 1) engine.feedPosition({ x: 30, y, headingDegrees: -90 }, (t += 100));
    let px = 30;
    return (x) => {
      for (px += 1; px <= x; px += 1) engine.feedPosition({ x: px, y: 34, headingDegrees: 0 }, (t += 100));
      px -= 1;
    };
  }

  it("is inactive with no destination", () => {
    const engine = engineFor(clinicText, entrance);
    expect(engine.getGuidance().active).toBe(false);
    expect(engine.getRerouteCount()).toBe(0);
  });

  it("gives distance left and the unit label in the sentence", () => {
    const engine = new Engine(ENGINE_OPTIONS);
    expect("errors" in engine.loadMap(clinicText)).toBe(false);
    engine.feedPosition({ x: entrance.x, y: entrance.y, headingDegrees: -90 }, 0);
    expect(isRoute(engine.setDestination({ placeId: "pharmacy" }))).toBe(true);
    const guidance = engine.getGuidance();
    expect(guidance.active).toBe(true);
    // 6 m north to the south corridor and 13.5 m east along it.
    expect(guidance.distanceLeftWorldUnits).toBeCloseTo(19.5, 6);
    expect(guidance.arrived).not.toBe(true);
    const sentence = engine.getGuidanceSentence();
    expect(sentence).toMatch(/\d+ m\b/);
    const bare = engineFor(clinicText, entrance);
    bare.setDestination({ placeId: "pharmacy" });
    expect(bare.getGuidanceSentence()).not.toMatch(/\d+ m\b/);
  });

  it("reports arrival within the app's arrival radius of 2 m and not outside it", () => {
    const engine = engineFor(clinicText, entrance, ENGINE_OPTIONS);
    engine.setDestination({ placeId: "pharmacy" });
    const walkTo = southCorridorWalker(engine);
    walkTo(pharmacyRoadPoint.x - 5.5);
    expect(engine.getGuidance().arrived).not.toBe(true);
    walkTo(pharmacyRoadPoint.x - 1.5);
    const guidance = engine.getGuidance();
    expect(guidance.arrived).toBe(true);
    expect(engine.getGuidanceSentence().toLowerCase()).toContain("arrived");
  });

  it("takes arrivalRadius as an engine option", () => {
    const engine = new Engine({ arrivalRadius: 8 });
    expect("errors" in engine.loadMap(clinicText)).toBe(false);
    engine.feedPosition({ x: entrance.x, y: entrance.y, headingDegrees: 0 }, 0);
    engine.setDestination({ placeId: "pharmacy" });
    // 5.5 m left: outside the app's radius of 2 m, inside this radius of 8 m.
    southCorridorWalker(engine)(pharmacyRoadPoint.x - 5.5);
    expect(engine.getGuidance().arrived).toBe(true);
  });

  it("counts a reroute once after the player leaves the route for the delay", () => {
    const engine = engineFor(clinicText, entrance, ENGINE_OPTIONS);
    engine.setDestination({ placeId: "pharmacy" });
    expect(engine.getRerouteCount()).toBe(0);
    engine.feedPosition({ x: 10, y: 22, headingDegrees: 0 }, 1000);
    engine.feedPosition({ x: 10, y: 22, headingDegrees: 0 }, 2500);
    expect(engine.getRerouteCount()).toBe(1);
    const route = engine.getRoute();
    expect(route).toBeDefined();
    expect(route!.parts[0]!.start.x).toBeCloseTo(10, 5);
    expect(route!.parts[0]!.start.y).toBeCloseTo(22, 5);
    engine.setDestination({ placeId: "reception" });
    expect(engine.getRerouteCount()).toBe(0);
  });

  it("does not reroute for a position on the route", () => {
    const engine = engineFor(clinicText, entrance, ENGINE_OPTIONS);
    engine.setDestination({ placeId: "pharmacy" });
    for (let t = 0; t < 5; t += 1) {
      engine.feedPosition({ x: 30 + t * 3, y: 34, headingDegrees: 0 }, 1000 * (t + 1));
    }
    expect(engine.getRerouteCount()).toBe(0);
  });
});

describe("engine support point 7: a view on a zero-size canvas", () => {
  it("is confirmed by the real-browser check in e2e/health.spec.ts (task 7.3)", () => {
    const row = readFileSync(new URL("../docs/engine-support.md", import.meta.url), "utf8")
      .split("\n")
      .find((line) => line.startsWith("| 7 |"));
    expect(row).toContain("confirmed in a real Chromium window");
    expect(row).toContain("e2e/health.spec.ts");
    expect(row).not.toContain("pending browser check");
    expect(row).not.toContain("not confirmed");
  });
});
