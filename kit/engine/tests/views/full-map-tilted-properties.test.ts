// Properties of the tilted full map: the anchor kept under pan and zoom, fit,
// the tilt range, and the still-layer key.
// **Validates: Requirements 8.3, 8.5, 8.6, 8.7, 8.8, 11.1, 11.2, 11.3**

import fc from "fast-check";
import { describe, expect, it } from "vitest";
import type { EngineMap, Position } from "../../src/types.js";
import { blockDetailKey, resolveBlockDetail, type ResolvedBlockDetail } from "../../src/views/block-drawing.js";
import type { Camera } from "../../src/views/camera.js";
import { FullMap } from "../../src/views/full-map.js";
import { RecordingCanvas } from "../../src/views/recording-canvas.js";
import { drawTiltedMapLayersCached, StillLayerCache, type StillKeyInputs } from "../../src/views/still-layer-cache.js";
import { resolveStyle } from "../../src/views/style.js";
import { projectTilted, unprojectTilted } from "../../src/views/tilted-projection.js";
import { isViewError } from "../../src/views/view-errors.js";
import { buildSpatialIndex, computeVisibleSet } from "../../src/views/visible-set.js";
import { smallTown } from "./helpers/small-town.js";

const RUNS = { numRuns: 100 };
const TOLERANCE_PX = 0.001;

function townWithBlocks(): EngineMap {
  const map = smallTown();
  map.props.push(
    { id: "b1", kind: "building", x: 20, y: 60, width: 14, height: 10, rotationDegrees: 0 },
    { id: "b2", kind: "tower", x: 82, y: 82, width: 8, height: 8, rotationDegrees: 0 },
  );
  return map;
}

function make(tilt: number, width: number, height: number): FullMap {
  const view = FullMap.create(townWithBlocks(), { tilted: true, tiltAngleDegrees: tilt, width, height });
  if (isViewError(view)) throw new Error(view.message);
  return view;
}

/** The camera after the view's keep-in-view rule: a fifth of the map stays inside the viewport. */
function keptInView(view: FullMap, camera: Camera): Camera {
  return (view as unknown as { clampPan(camera: Camera): Camera }).clampPan(camera);
}

const tiltArb = fc.double({ min: 20, max: 70, noNaN: true });
const sizeArb = fc.record({ width: fc.integer({ min: 240, max: 900 }), height: fc.integer({ min: 240, max: 700 }) });
const unit = fc.double({ min: 0, max: 1, noNaN: true });

/** A screen point below the horizon, inside the viewport, away from the edges. */
function screenPoint(u: number, v: number, width: number, height: number): { x: number; y: number } {
  return { x: width * (0.1 + 0.8 * u), y: height * (0.1 + 0.8 * v) };
}

describe("Property 12: north stays up and the camera anchor is preserved under tilt", () => {
  it("keeps the ground point under the pointer after a pan", () => {
    fc.assert(
      fc.property(tiltArb, sizeArb, unit, unit, fc.double({ min: -15, max: 15, noNaN: true }), fc.double({ min: -15, max: 15, noNaN: true }), (tilt, size, u, v, dx, dy) => {
        const view = make(tilt, size.width, size.height);
        const before = view.getCamera();
        const start = screenPoint(u, v, size.width, size.height);
        const ground = unprojectTilted(start, tilt, before);
        expect(isViewError(ground)).toBe(false);
        if (isViewError(ground)) return;
        const result = view.pan(dx, dy, start);
        expect(isViewError(result)).toBe(false);
        const after = view.getCamera();
        const s = projectTilted(ground, 0, tilt, after);
        expect(isViewError(s)).toBe(false);
        if (isViewError(s)) return;
        expect(Math.abs(s.x - (start.x + dx))).toBeLessThan(TOLERANCE_PX);
        expect(Math.abs(s.y - (start.y + dy))).toBeLessThan(TOLERANCE_PX);
        expect(after.rotationDegrees).toBe(0);
      }),
      RUNS,
    );
  });

  it("keeps the ground point under the anchor after a zoom", () => {
    fc.assert(
      fc.property(tiltArb, sizeArb, unit, unit, fc.double({ min: 1, max: 1.6, noNaN: true }), (tilt, size, u, v, factor) => {
        const view = make(tilt, size.width, size.height);
        const before = view.getCamera();
        const anchor = screenPoint(u, v, size.width, size.height);
        const ground = unprojectTilted(anchor, tilt, before);
        expect(isViewError(ground)).toBe(false);
        if (isViewError(ground)) return;
        const result = view.zoomAt(anchor, factor);
        expect(isViewError(result)).toBe(false);
        const after = view.getCamera();
        expect(after.zoom).toBeGreaterThanOrEqual(before.zoom);
        expect(after.rotationDegrees).toBe(0);

        // The camera that keeps the ground point under the anchor at the new zoom.
        const moved = unprojectTilted(anchor, tilt, { ...before, zoom: after.zoom });
        expect(isViewError(moved)).toBe(false);
        if (isViewError(moved)) return;
        const free: Camera = {
          ...before,
          zoom: after.zoom,
          centerX: before.centerX + (ground.x - moved.x),
          centerY: before.centerY + (ground.y - moved.y),
        };
        // A zoom far into a corner would push the map out of the view. The
        // view then keeps a fifth of the map inside (the rule of every pan),
        // and the anchor gives way by exactly that much, never by more.
        const kept = keptInView(view, free);
        expect(after.centerX).toBeCloseTo(kept.centerX, 9);
        expect(after.centerY).toBeCloseTo(kept.centerY, 9);
        if (kept.centerX !== free.centerX || kept.centerY !== free.centerY) return;

        const s = projectTilted(ground, 0, tilt, after);
        expect(isViewError(s)).toBe(false);
        if (isViewError(s)) return;
        expect(Math.abs(s.x - anchor.x)).toBeLessThan(TOLERANCE_PX);
        expect(Math.abs(s.y - anchor.y)).toBeLessThan(TOLERANCE_PX);
      }),
      RUNS,
    );
  });

  it("gives way at the anchor only by what keeps the map in view (a zoom far into a corner)", () => {
    // Found by the property above about once in ten thousand cases.
    const view = make(20, 240, 471);
    const before = view.getCamera();
    const anchor = screenPoint(0, 0.9996713111427566, 240, 471);
    const ground = unprojectTilted(anchor, 20, before);
    if (isViewError(ground)) throw new Error(ground.message);
    expect(isViewError(view.zoomAt(anchor, 1.6))).toBe(false);
    const after = view.getCamera();
    const moved = unprojectTilted(anchor, 20, { ...before, zoom: after.zoom });
    if (isViewError(moved)) throw new Error(moved.message);
    const free: Camera = {
      ...before,
      zoom: after.zoom,
      centerX: before.centerX + (ground.x - moved.x),
      centerY: before.centerY + (ground.y - moved.y),
    };
    const kept = keptInView(view, free);
    expect(kept).not.toEqual(free);
    expect(after.centerX).toBeCloseTo(kept.centerX, 9);
    expect(after.centerY).toBeCloseTo(kept.centerY, 9);
  });

  it("refuses a pointer above the horizon and leaves the camera unchanged", () => {
    fc.assert(
      fc.property(tiltArb, sizeArb, fc.double({ min: -2000, max: -1000, noNaN: true }), (tilt, size, y) => {
        const view = make(tilt, size.width, size.height);
        const before = view.getCamera();
        const anchor = { x: size.width / 2, y };
        const zoomed = view.zoomAt(anchor, 1.2);
        const panned = view.pan(5, 5, anchor);
        expect(isViewError(zoomed)).toBe(true);
        expect(isViewError(panned)).toBe(true);
        expect(view.getCamera()).toEqual(before);
      }),
      RUNS,
    );
  });
});

describe("Property 13: fit covers the whole extent under tilt", () => {
  it("puts all four corners of the extent inside the viewport after any pan and zoom", () => {
    // Building a tilted view costs about 6 ms (the fit solves the tilted
    // projection by bisection). The tilt and size come from a small set, one
    // view is built per pair and reused, and every case still pans and zooms
    // it with its own random values before the fit, so the assertions are the same.
    const pool = new Map<string, FullMap>();
    fc.assert(
      fc.property(
        fc.constantFrom(20, 32.5, 45, 57, 70),
        fc.constantFrom({ width: 240, height: 240 }, { width: 375, height: 667 }, { width: 900, height: 700 }, { width: 600, height: 300 }),
        fc.double({ min: -40, max: 40, noNaN: true }),
        fc.double({ min: 1, max: 3, noNaN: true }),
        (tilt, size, shift, factor) => {
        const key = `${size.width}x${size.height}@${tilt}`;
        let view = pool.get(key);
        if (view === undefined) {
          view = make(tilt, size.width, size.height);
          pool.set(key, view);
        }
        view.pan(shift, -shift);
        view.zoomAt({ x: size.width / 2, y: size.height * 0.6 }, factor);
        expect(isViewError(view.fit())).toBe(false);
        const camera = view.getCamera();
        expect(camera.rotationDegrees).toBe(0);
        for (const corner of [
          { x: 0, y: 0 },
          { x: 100, y: 0 },
          { x: 100, y: 100 },
          { x: 0, y: 100 },
        ]) {
          const s = projectTilted(corner, 0, tilt, camera);
          expect(isViewError(s)).toBe(false);
          if (isViewError(s)) continue;
          expect(s.x).toBeGreaterThanOrEqual(-1e-6);
          expect(s.x).toBeLessThanOrEqual(camera.viewportWidth + 1e-6);
          expect(s.y).toBeGreaterThanOrEqual(-1e-6);
          expect(s.y).toBeLessThanOrEqual(camera.viewportHeight + 1e-6);
        }
        },
      ),
      RUNS,
    );
  });
});

describe("Property 14: tilt angle range is enforced", () => {
  const outside = fc.oneof(
    fc.double({ min: -1e6, max: 19.999, noNaN: true }),
    fc.double({ min: 70.001, max: 1e6, noNaN: true }),
    fc.constantFrom(Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY),
  );

  it("gives a plain view error for a value outside 20 to 70 or not finite", () => {
    fc.assert(
      fc.property(outside, (angle) => {
        const view = FullMap.create(townWithBlocks(), { tilted: true, tiltAngleDegrees: angle });
        expect(isViewError(view)).toBe(true);
        if (isViewError(view)) {
          expect(view.message).toMatch(/tilt angle/);
          expect(view.message.length).toBeGreaterThan(10);
        }
      }),
      RUNS,
    );
  });

  it("accepts every value from 20 to 70", () => {
    fc.assert(
      fc.property(tiltArb, (angle) => {
        expect(isViewError(FullMap.create(townWithBlocks(), { tilted: true, tiltAngleDegrees: angle }))).toBe(false);
      }),
      RUNS,
    );
  });
});

describe("Property 21: the still-layer key changes exactly when a cache-relevant input changes (full map)", () => {
  const map = townWithBlocks();
  const style = resolveStyle(map.style).resolved;
  const visible = computeVisibleSet(buildSpatialIndex(map), { minX: -1e4, minY: -1e4, maxX: 1e4, maxY: 1e4 });
  const baseCamera: Camera = {
    centerX: 50,
    centerY: 50,
    zoom: 1.5,
    rotationDegrees: 0,
    viewportWidth: 300,
    viewportHeight: 300,
  };
  const baseDetail = resolveBlockDetail(undefined);

  interface Setup {
    camera: Camera;
    mapVersion: number;
    styleVersion: number;
    pixelRatio: number;
    imagesSignature: string;
    destinationPlaceId: string | undefined;
    tilt: number;
    detail: ResolvedBlockDetail;
    position: Position;
  }

  const base: Setup = {
    camera: baseCamera,
    mapVersion: 1,
    styleVersion: 1,
    pixelRatio: 1,
    imagesSignature: "",
    destinationPlaceId: undefined,
    tilt: 35,
    detail: baseDetail,
    position: { x: 10, y: 0, headingDegrees: 0 },
  };

  function render(canvas: RecordingCanvas, cache: StillLayerCache, s: Setup): void {
    const keys: StillKeyInputs = {
      mapVersion: s.mapVersion,
      styleVersion: s.styleVersion,
      camera: s.camera,
      pixelRatio: s.pixelRatio,
      imagesSignature: s.imagesSignature,
      destinationPlaceId: s.destinationPlaceId,
      tiltAngleDegrees: s.tilt,
      blockDetailKey: blockDetailKey(s.detail),
    };
    drawTiltedMapLayersCached(
      canvas,
      {
        map,
        style,
        camera: s.camera,
        visible,
        position: s.position,
        destinationPlaceId: s.destinationPlaceId,
        tiltAngleDegrees: s.tilt,
        blockDetail: s.detail,
      },
      cache,
      keys,
      true,
    );
  }

  /** What each change touches: the Below group, the Above group, or neither. */
  type Change = { name: string; below: boolean; above: boolean; apply: (s: Setup, n: number) => Setup };
  const changes: Change[] = [
    { name: "map", below: true, above: true, apply: (s, n) => ({ ...s, mapVersion: s.mapVersion + n }) },
    { name: "style", below: true, above: true, apply: (s, n) => ({ ...s, styleVersion: s.styleVersion + n }) },
    { name: "centre x", below: true, above: true, apply: (s, n) => ({ ...s, camera: { ...s.camera, centerX: s.camera.centerX + n } }) },
    { name: "centre y", below: true, above: true, apply: (s, n) => ({ ...s, camera: { ...s.camera, centerY: s.camera.centerY + n } }) },
    { name: "zoom", below: true, above: true, apply: (s, n) => ({ ...s, camera: { ...s.camera, zoom: s.camera.zoom + n / 10 } }) },
    { name: "width", below: true, above: true, apply: (s, n) => ({ ...s, camera: { ...s.camera, viewportWidth: s.camera.viewportWidth + n } }) },
    { name: "height", below: true, above: true, apply: (s, n) => ({ ...s, camera: { ...s.camera, viewportHeight: s.camera.viewportHeight + n } }) },
    { name: "pixel ratio", below: true, above: true, apply: (s, n) => ({ ...s, pixelRatio: s.pixelRatio + n }) },
    { name: "pictures", below: true, above: true, apply: (s, n) => ({ ...s, imagesSignature: `pic${n}` }) },
    { name: "tilt", below: true, above: true, apply: (s, n) => ({ ...s, tilt: s.tilt + n }) },
    {
      name: "block detail",
      below: true,
      above: false,
      apply: (s, n) => ({ ...s, detail: { windows: n % 2 === 1, roofRim: n % 3 === 1, shadow: n % 5 === 1 } }),
    },
    { name: "destination", below: false, above: true, apply: (s, n) => ({ ...s, destinationPlaceId: `p${n}` }) },
    { name: "player position", below: false, above: false, apply: (s, n) => ({ ...s, position: { ...s.position, x: s.position.x + n } }) },
  ];

  it("redraws exactly the groups that read the changed input, and neither for live inputs", () => {
    fc.assert(
      fc.property(fc.constantFrom(...changes), fc.integer({ min: 1, max: 9 }), (change, n) => {
        const canvas = new RecordingCanvas();
        const cache = new StillLayerCache();
        // A group counts as redrawn when its layer was made again or cleared again
        // (a new size or pixel ratio makes a new layer).
        const stamp = (): { layer: unknown; clears: number }[] =>
          [cache.belowLayer, cache.aboveLayer].map((l) => ({
            layer: l,
            clears: (l?.canvas as RecordingCanvas | undefined)?.clearCount ?? 0,
          }));
        render(canvas, cache, base);
        const first = stamp();
        render(canvas, cache, base);
        expect(stamp()).toEqual(first);
        const next = change.apply(base, n);
        // The block detail option for n that matches the base option is not a change.
        if (change.name === "block detail" && blockDetailKey(next.detail) === blockDetailKey(base.detail)) return;
        render(canvas, cache, next);
        const after = stamp();
        const redrawn = (i: number): boolean =>
          after[i]!.layer !== first[i]!.layer || after[i]!.clears !== first[i]!.clears;
        expect(redrawn(0), `${change.name} below`).toBe(change.below);
        expect(redrawn(1), `${change.name} above`).toBe(change.above);
      }),
      RUNS,
    );
  });
});
