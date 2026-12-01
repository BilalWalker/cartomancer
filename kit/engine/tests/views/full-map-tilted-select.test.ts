// Picking places and roads on the tilted full map: marker tap, two markers in
// the radius, road snap, refusal at the horizon, and the same keyboard focus
// text as the flat map; then the properties of picking.
// **Validates: Requirements 8.10, 9.1, 9.2, 9.3, 9.4, 9.5, 9.6, 9.7, 9.8**

import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { snapToRoad } from "../../src/snapping.js";
import type { EngineMap } from "../../src/types.js";
import {
  FullMap,
  SELECT_MAX_ROAD_DISTANCE_PX,
  SELECT_MAX_ROAD_DISTANCE_UNITS,
  type FullMapSelection,
} from "../../src/views/full-map.js";
import { HIT_RADIUS_PX } from "../../src/views/hit-test.js";
import { projectTilted, unprojectTilted } from "../../src/views/tilted-projection.js";
import { isViewError } from "../../src/views/view-errors.js";
import { smallTown } from "./helpers/small-town.js";

const TILT = 35;

interface Rig {
  view: FullMap;
  chosen: FullMapSelection[];
}

function rig(map: EngineMap, options: { tilted?: boolean; tilt?: number; width?: number; height?: number } = {}): Rig {
  const chosen: FullMapSelection[] = [];
  const view = FullMap.create(map, {
    width: options.width ?? 300,
    height: options.height ?? 300,
    tilted: options.tilted ?? true,
    tiltAngleDegrees: options.tilt ?? TILT,
    onSelect: (s) => chosen.push(s),
  });
  if (isViewError(view)) throw new Error(view.message);
  return { view, chosen };
}

function screenOf(view: FullMap, x: number, y: number, tilt = TILT): { x: number; y: number } {
  const s = projectTilted({ x, y }, 0, tilt, view.getCamera());
  if (isViewError(s)) throw new Error(s.message);
  return s;
}

function place(id: string, x: number, y: number): EngineMap["places"][number] {
  return { id, name: `Place ${id}`, category: "shop", x, y };
}

describe("picking on the tilted full map: examples", () => {
  it("selects a place when its projected marker is tapped", () => {
    const { view, chosen } = rig(smallTown());
    const s = screenOf(view, 100, 50);
    const result = view.select({ x: s.x + 3, y: s.y - 2 });
    expect(isViewError(result)).toBe(false);
    expect(chosen).toEqual([{ kind: "place", placeId: "p2" }]);
  });

  it("chooses the nearer of two markers inside the radius, and the smaller id on a tie", () => {
    const map = smallTown();
    map.places = [place("a", 40, 0), place("b", 46, 0), place("c", 70, 100), place("d", 70, 100)];
    const { view, chosen } = rig(map);
    const a = screenOf(view, 40, 0);
    const b = screenOf(view, 46, 0);
    expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeLessThan(HIT_RADIUS_PX);
    const nearB = { x: b.x - 1, y: b.y };
    view.select(nearB);
    expect(chosen[0]).toEqual({ kind: "place", placeId: "b" });
    const c = screenOf(view, 70, 100);
    view.select(c);
    expect(chosen[1]).toEqual({ kind: "place", placeId: "c" });
  });

  it("snaps a tap that misses every marker to the road and passes the ground point", () => {
    const map = smallTown();
    map.places = [];
    const { view, chosen } = rig(map);
    const s = screenOf(view, 30, 2);
    const result = view.select(s);
    expect(isViewError(result)).toBe(false);
    const selection = chosen[0]!;
    expect(selection.kind).toBe("point");
    if (selection.kind === "point") {
      expect(selection.point.x).toBeCloseTo(30, 3);
      expect(selection.point.y).toBeCloseTo(2, 3);
    }
  });

  it("resolves a tap on a roof to the ground point of the tapped pixel", () => {
    const map = smallTown();
    map.places = [];
    map.props.push({ id: "b1", kind: "building", x: 50, y: 0, width: 10, height: 10, rotationDegrees: 0 });
    const { view, chosen } = rig(map);
    const roof = projectTilted({ x: 50, y: 0 }, 30, TILT, view.getCamera());
    if (isViewError(roof)) throw new Error(roof.message);
    const ground = unprojectTilted(roof, TILT, view.getCamera());
    if (isViewError(ground)) throw new Error(ground.message);
    view.select(roof);
    const selection = chosen[0]!;
    expect(selection.kind).toBe("point");
    if (selection.kind === "point") {
      expect(selection.point.x).toBeCloseTo(ground.x, 6);
      expect(selection.point.y).toBeCloseTo(ground.y, 6);
    }
  });

  it("refuses a tap above the horizon with a plain error and leaves the camera as it was", () => {
    const { view, chosen } = rig(smallTown());
    const before = view.getCamera();
    for (const y of [-1, -50, -100000]) {
      const result = view.select({ x: 150, y });
      expect(isViewError(result)).toBe(true);
      if (isViewError(result)) expect(result.message).toMatch(/no destination was set/);
    }
    expect(view.getCamera()).toEqual(before);
    expect(chosen).toEqual([]);
    const horizon = unprojectTilted({ x: 150, y: -10000 }, TILT, before);
    expect(isViewError(horizon)).toBe(true);
    if (isViewError(horizon)) expect(horizon.message).toMatch(/horizon/);
  });

  it("refuses a tap too far from any road, as the flat map does", () => {
    const map = smallTown();
    map.places = [];
    const { view, chosen } = rig(map);
    view.zoomAt({ x: 150, y: 150 }, 4);
    const camera = view.getCamera();
    const far = unprojectTilted({ x: 150, y: 150 }, TILT, camera);
    if (isViewError(far)) throw new Error(far.message);
    const snapped = snapToRoad(map, far);
    if (!("x" in snapped)) throw new Error("no road");
    const limit = Math.min(SELECT_MAX_ROAD_DISTANCE_UNITS, SELECT_MAX_ROAD_DISTANCE_PX / camera.zoom);
    const distance = Math.hypot(snapped.x - far.x, snapped.y - far.y);
    const result = view.select({ x: 150, y: 150 });
    expect(isViewError(result)).toBe(distance > limit);
    expect(chosen.length).toBe(distance > limit ? 0 : 1);
  });

  it("gives the same keyboard focus and activation text as the flat map", () => {
    const flat = rig(smallTown(), { tilted: false });
    const tilted = rig(smallTown());
    expect(tilted.view.focusNextPlace().text).toBe(flat.view.focusNextPlace().text);
    expect(tilted.view.focusNextPlace().text).toBe(flat.view.focusNextPlace().text);
    expect(tilted.view.focusPreviousPlace().text).toBe(flat.view.focusPreviousPlace().text);
    expect(tilted.view.activateFocusedPlace().text).toBe(flat.view.activateFocusedPlace().text);
    expect(tilted.chosen).toEqual(flat.chosen);
    expect(tilted.view.getFocusedPlaceId()).toBe(flat.view.getFocusedPlaceId());
  });
});

// A view with a random size, tilt and camera, reached by the view's own pan and zoom.
const viewArb = fc
  .record({
    width: fc.integer({ min: 200, max: 800 }),
    height: fc.integer({ min: 200, max: 800 }),
    tilt: fc.double({ min: 20, max: 70, noNaN: true }),
    zoomFactor: fc.double({ min: 0.5, max: 3, noNaN: true }),
    dx: fc.double({ min: -60, max: 60, noNaN: true }),
    dy: fc.double({ min: -60, max: 60, noNaN: true }),
    u: fc.double({ min: 0, max: 1, noNaN: true }),
    v: fc.double({ min: 0, max: 1, noNaN: true }),
  });

function shaped(
  map: EngineMap,
  r: { width: number; height: number; tilt: number; zoomFactor: number; dx: number; dy: number },
): Rig {
  const made = rig(map, { width: r.width, height: r.height, tilt: r.tilt });
  made.view.zoomAt({ x: r.width / 2, y: r.height / 2 }, r.zoomFactor);
  made.view.pan(r.dx, r.dy);
  return made;
}

// Property 15 only: building a tilted view costs about 6 ms (the fit solves the
// tilted projection by bisection), which for 200 cases is most of the test
// time. The shape (size and tilt) is therefore drawn from a small set, one view
// is built per shape and reused, and every case still moves it with its own
// random zoom and pan. The camera of a reused view is one the view's own zoom
// and pan reach, so every assertion holds exactly as before.
const SIZES: readonly (readonly [number, number])[] = [
  [300, 300],
  [375, 667],
  [800, 600],
  [600, 800],
];
const TILTS: readonly number[] = [20, 32.5, 45, 57, 70];

const pooledViewArb = fc.record({
  size: fc.constantFrom(...SIZES),
  tilt: fc.constantFrom(...TILTS),
  zoomFactor: fc.double({ min: 0.5, max: 3, noNaN: true }),
  dx: fc.double({ min: -60, max: 60, noNaN: true }),
  dy: fc.double({ min: -60, max: 60, noNaN: true }),
});

function pooledShape(
  pool: Map<string, Rig>,
  map: EngineMap,
  r: { size: readonly [number, number]; tilt: number; zoomFactor: number; dx: number; dy: number },
): Rig & { width: number; height: number } {
  const [width, height] = r.size;
  const key = `${width}x${height}@${r.tilt}`;
  let made = pool.get(key);
  if (made === undefined) {
    made = rig(map, { width, height, tilt: r.tilt });
    pool.set(key, made);
  }
  made.chosen.length = 0;
  made.view.zoomAt({ x: width / 2, y: height / 2 }, r.zoomFactor);
  made.view.pan(r.dx, r.dy);
  return { ...made, width, height };
}

// A screen tap built near a road, so that many generated taps reach the road
// snap (a tap drawn uniformly over the viewport mostly lands in empty ground).
// `t` runs along the road, `k` is the sideways offset in units of the snap limit.
function tapNearRoad(
  view: FullMap,
  tilt: number,
  t: number,
  k: number,
  diagonal: boolean,
): { screen: { x: number; y: number }; ground: { x: number; y: number } } | undefined {
  const camera = view.getCamera();
  const limit = Math.min(SELECT_MAX_ROAD_DISTANCE_UNITS, SELECT_MAX_ROAD_DISTANCE_PX / camera.zoom);
  const ground = { x: 100 * t, y: (diagonal ? 100 * t : 0) + k * limit };
  const screen = projectTilted(ground, 0, tilt, camera);
  if (isViewError(screen)) return undefined;
  if (screen.x < 0 || screen.y < 0 || screen.x > camera.viewportWidth || screen.y > camera.viewportHeight) {
    return undefined;
  }
  return { screen, ground };
}

describe("Property 15: projection and picking round-trip under tilt", () => {
  it("a tapped pixel gives the ground point that projects back to the pixel", () => {
    const map = smallTown();
    map.places = [];
    map.roads = [{ id: "big", fromNodeId: "n1", toNodeId: "n3", width: 4, kind: "main" }];
    map.usableRoadIds = new Set(["big"]);
    let exercised = 0;
    const pool = new Map<string, Rig>();
    fc.assert(
      fc.property(pooledViewArb, fc.double({ min: 0, max: 1, noNaN: true }), fc.double({ min: -0.5, max: 0.5, noNaN: true }), (r, t, k) => {
        const { view, chosen } = pooledShape(pool, map, r);
        const camera = view.getCamera();
        const tap = tapNearRoad(view, r.tilt, t, k, true);
        if (tap === undefined) return;
        // The tap is the projection of a known ground point; the inverse must give it back.
        const screen = tap.screen;
        const ground = unprojectTilted(screen, r.tilt, camera);
        if (isViewError(ground)) throw new Error(ground.message);
        expect(Math.hypot(ground.x - tap.ground.x, ground.y - tap.ground.y)).toBeLessThanOrEqual(0.001);
        const result = view.select(screen);
        if (isViewError(result)) throw new Error(result.message); // within half the limit of the road
        exercised++;
        const picked = chosen[0]!;
        expect(picked.kind).toBe("point");
        if (picked.kind !== "point") return;
        expect(picked.point.x).toBeCloseTo(ground.x, 6);
        expect(picked.point.y).toBeCloseTo(ground.y, 6);
        const back = projectTilted(picked.point, 0, r.tilt, camera);
        if (isViewError(back)) throw new Error(back.message);
        expect(Math.abs(back.x - screen.x)).toBeLessThanOrEqual(0.001);
        expect(Math.abs(back.y - screen.y)).toBeLessThanOrEqual(0.001);
      }),
      { numRuns: 200 },
    );
    console.info(`P15a exercised ${exercised}/200`);
    expect(exercised).toBeGreaterThanOrEqual(60);
  });

  it("a tap on a projected marker selects that place", () => {
    let exercised = 0;
    const pool = new Map<string, Rig>();
    const map = smallTown();
    fc.assert(
      fc.property(pooledViewArb, fc.constantFrom("p1", "p2"), (r, id) => {
        const { view, chosen } = pooledShape(pool, map, r);
        const target = map.places.find((p) => p.id === id)!;
        const s = projectTilted({ x: target.x, y: target.y }, 0, r.tilt, view.getCamera());
        if (isViewError(s)) return;
        const { viewportWidth: w, viewportHeight: h } = view.getCamera();
        if (s.x < 0 || s.y < 0 || s.x > w || s.y > h) return;
        exercised++;
        view.select(s);
        expect(chosen).toEqual([{ kind: "place", placeId: id }]);
      }),
      { numRuns: 200 },
    );
    console.info(`P15b exercised ${exercised}/200`);
    expect(exercised).toBeGreaterThanOrEqual(60);
  });
});

describe("Property 16: place selection breaks ties by screen distance then id", () => {
  it("picks the nearest marker in the radius, the smaller id on equal distance", () => {
    const placesArb = fc.array(
      fc.record({
        id: fc.constantFrom("a", "b", "c", "d"),
        x: fc.integer({ min: 30, max: 40 }),
        y: fc.integer({ min: 30, max: 40 }),
      }),
      { minLength: 2, maxLength: 4 },
    );
    let withHit = 0;
    let withTwo = 0;
    fc.assert(
      fc.property(viewArb, placesArb, fc.double({ min: -25, max: 25, noNaN: true }), fc.double({ min: -25, max: 25, noNaN: true }), (r, raw, ox, oy) => {
        const seen = new Set<string>();
        const places = raw.filter((p) => !seen.has(p.id) && seen.add(p.id)).map((p) => place(p.id, p.x, p.y));
        if (places.length < 2) return;
        const map = smallTown();
        map.places = places;
        const { view, chosen } = shaped(map, r);
        const camera = view.getCamera();
        const first = projectTilted({ x: places[0]!.x, y: places[0]!.y }, 0, r.tilt, camera);
        if (isViewError(first)) return;
        const tap = { x: first.x + ox, y: first.y + oy };
        if (tap.x < 0 || tap.y < 0 || tap.x > camera.viewportWidth || tap.y > camera.viewportHeight) return;
        const scored: { id: string; d: number }[] = [];
        for (const p of places) {
          const s = projectTilted({ x: p.x, y: p.y }, 0, r.tilt, camera);
          if (isViewError(s)) continue;
          scored.push({ id: p.id, d: Math.hypot(s.x - tap.x, s.y - tap.y) });
        }
        if (scored.some((s) => Math.abs(s.d - HIT_RADIUS_PX) < 1e-6)) return;
        const inside = scored.filter((s) => s.d <= HIT_RADIUS_PX);
        view.select(tap);
        const picked = chosen[0];
        if (inside.length === 0) {
          expect(picked?.kind === "place").toBe(false);
          return;
        }
        withHit++;
        if (inside.length >= 2) withTwo++;
        const best = Math.min(...inside.map((s) => s.d));
        const winners = inside.filter((s) => s.d <= best + 1e-9).map((s) => s.id).sort();
        expect(picked).toEqual({ kind: "place", placeId: winners[0] });
      }),
      { numRuns: 200 },
    );
    console.info(`P16 with a hit ${withHit}/200, with two or more in the radius ${withTwo}/200`);
    expect(withHit).toBeGreaterThanOrEqual(60);
    expect(withTwo).toBeGreaterThanOrEqual(30);
  });
});

describe("Property 17: a tap that misses every marker snaps to the nearest road point", () => {
  it("is accepted exactly when the nearest road point is within the limit", () => {
    const map = smallTown();
    map.places = [];
    let accepted = 0;
    let refused = 0;
    fc.assert(
      fc.property(viewArb, fc.double({ min: 0, max: 1, noNaN: true }), fc.double({ min: -1.6, max: 1.6, noNaN: true }), fc.boolean(), (r, t, k, nearRoad) => {
        const { view, chosen } = shaped(map, r);
        const camera = view.getCamera();
        // Half the taps are built near the top road, half are spread over the viewport.
        const near = nearRoad ? tapNearRoad(view, r.tilt, t, k, false) : undefined;
        if (nearRoad && near === undefined) return;
        const screen = near?.screen ?? { x: r.u * camera.viewportWidth, y: r.v * camera.viewportHeight };
        const ground = unprojectTilted(screen, r.tilt, camera);
        if (isViewError(ground)) return;
        const snapped = snapToRoad(map, ground);
        if (!("x" in snapped)) throw new Error("the town has roads");
        const limit = Math.min(SELECT_MAX_ROAD_DISTANCE_UNITS, SELECT_MAX_ROAD_DISTANCE_PX / camera.zoom);
        const distance = Math.hypot(snapped.x - ground.x, snapped.y - ground.y);
        if (Math.abs(distance - limit) < 1e-9) return;
        const result = view.select(screen);
        if (distance > limit) refused++;
        else accepted++;
        expect(isViewError(result)).toBe(distance > limit);
        expect(chosen.length).toBe(distance > limit ? 0 : 1);
      }),
      { numRuns: 200 },
    );
    console.info(`P17 accepted ${accepted}, refused ${refused} of 200`);
    expect(accepted).toBeGreaterThanOrEqual(30);
    expect(refused).toBeGreaterThanOrEqual(30);
  });
});

describe("Property 18: a point above the horizon is refused without changing the camera", () => {
  it("returns a view error and keeps the camera and the selection untouched", () => {
    fc.assert(
      fc.property(viewArb, fc.double({ min: 0.001, max: 1e6, noNaN: true }), (r, above) => {
        const { view, chosen } = shaped(smallTown(), r);
        const before = view.getCamera();
        // The horizon row lies 0.75 viewport heights above the top edge; the
        // generated row is at or above it (the extra distance is at least 0.001).
        const y = -0.75 * before.viewportHeight - above;
        const screen = { x: r.u * before.viewportWidth, y };
        const direct = unprojectTilted(screen, r.tilt, before);
        expect(isViewError(direct)).toBe(true);
        if (isViewError(direct)) expect(direct.message).toMatch(/horizon/);
        const result = view.select(screen);
        expect(isViewError(result)).toBe(true);
        expect(view.getCamera()).toEqual(before);
        expect(chosen).toEqual([]);
      }),
      { numRuns: 200 },
    );
  });
});
