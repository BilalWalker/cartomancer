// Properties of the tilted minimap: the 40 by 40 rule, the block detail it
// honours, and the still-layer key.
// **Validates: Requirements 10.4, 10.6, 11.1, 11.2, 11.3**

import fc from "fast-check";
import { describe, expect, it } from "vitest";
import type { EngineMap, Position, Route } from "../../src/types.js";
import { blockDetailKey, resolveBlockDetail, type ResolvedBlockDetail } from "../../src/views/block-drawing.js";
import type { Camera } from "../../src/views/camera.js";
import { Minimap, type MinimapState } from "../../src/views/minimap.js";
import { RecordingCanvas } from "../../src/views/recording-canvas.js";
import { drawTiltedMapLayersCached, StillLayerCache, type StillKeyInputs } from "../../src/views/still-layer-cache.js";
import { resolveStyle } from "../../src/views/style.js";
import { isViewError } from "../../src/views/view-errors.js";
import { buildSpatialIndex, computeVisibleSet } from "../../src/views/visible-set.js";
import { smallTown } from "./helpers/small-town.js";

const RUNS = { numRuns: 100 };

const ROUTE: Route = {
  parts: [{ roadId: "r1", direction: "forward", start: { x: 0, y: 0 }, end: { x: 100, y: 0 } }],
  lengthWorldUnits: 100,
  destination: { point: { x: 100, y: 0 } },
};

function townWithBlocks(): EngineMap {
  const map = smallTown();
  map.props.push(
    { id: "b1", kind: "building", x: 20, y: 60, width: 14, height: 10, rotationDegrees: 0 },
    { id: "b2", kind: "tower", x: 82, y: 82, width: 8, height: 8, rotationDegrees: 0 },
  );
  return map;
}

function create(options: Parameters<typeof Minimap.create>[1]): Minimap {
  const view = Minimap.create(townWithBlocks(), options);
  if (isViewError(view)) throw new Error(view.message);
  return view;
}

function draw(view: Minimap, canvas: RecordingCanvas, state: MinimapState, t: number): string[] {
  const result = view.draw(canvas, state, t);
  if (isViewError(result)) throw new Error(result.message);
  return result.notices.map((n) => n.message);
}

/** Every call on the canvas and on its layers, objects replaced by a mark. */
function allCalls(canvas: RecordingCanvas): unknown[][] {
  const flatten = (c: RecordingCanvas): unknown[][] =>
    c.getCalls().map((call) => [
      call.op,
      ...call.args.map((a) => (typeof a === "object" && a !== null && !Array.isArray(a) ? "[object]" : a)),
    ]);
  return [...flatten(canvas), ...canvas.getLayers().flatMap((l) => flatten(l.canvas))];
}

const style = resolveStyle(townWithBlocks().style).resolved;
const tiltArb = fc.double({ min: 20, max: 70, noNaN: true });

describe("Property 19: the minimum-size rule holds for the tilted minimap", () => {
  const small = fc.double({ min: 1, max: 39.999, noNaN: true });
  const large = fc.double({ min: 40, max: 400, noNaN: true });

  it("draws no circle and gives the notice when a side is under 40 CSS pixels", () => {
    fc.assert(
      fc.property(
        tiltArb,
        fc.constantFrom("width", "height", "both"),
        small,
        small,
        large,
        (tilt, which, s1, s2, big) => {
          const width = which === "height" ? big : s1;
          const height = which === "width" ? big : s2;
          const canvas = new RecordingCanvas();
          const notices = draw(create({ tilted: true, tiltAngleDegrees: tilt, width, height }), canvas, { position: { x: 50, y: 0, headingDegrees: 0 } }, 0);
          expect(canvas.findCalls("arc")).toHaveLength(0);
          expect(notices.some((m) => m.includes("at least 40 by 40 CSS pixels"))).toBe(true);
        },
      ),
      RUNS,
    );
  });

  it("draws the circle and gives no such notice when both sides are 40 or more", () => {
    fc.assert(
      fc.property(tiltArb, large, large, (tilt, width, height) => {
        const canvas = new RecordingCanvas();
        const notices = draw(create({ tilted: true, tiltAngleDegrees: tilt, width, height }), canvas, { position: { x: 50, y: 0, headingDegrees: 0 } }, 0);
        expect(canvas.findCalls("arc").length).toBeGreaterThan(0);
        expect(notices.some((m) => m.includes("at least 40 by 40"))).toBe(false);
      }),
      RUNS,
    );
  });
});

describe("Property 20: the minimap never draws window rows or a roof rim, and draws shadows only when asked", () => {
  const detailArb = fc.record({ windows: fc.boolean(), roofRim: fc.boolean(), shadow: fc.boolean() });
  const positionArb = fc.record({
    x: fc.double({ min: 5, max: 95, noNaN: true }),
    y: fc.double({ min: 40, max: 95, noNaN: true }),
    headingDegrees: fc.double({ min: 0, max: 359.9, noNaN: true }),
  });

  it("holds for generated detail options, positions, headings and tilts", () => {
    let withShadowSeen = 0;
    fc.assert(
      fc.property(detailArb, positionArb, tiltArb, (detail, position, tilt) => {
        const state: MinimapState = { position, remainingRoute: ROUTE };
        const run = (d: object): RecordingCanvas => {
          const canvas = new RecordingCanvas();
          draw(create({ tilted: true, tiltAngleDegrees: tilt, width: 300, height: 300, zoom: 2, blockDetail: d }), canvas, state, 0);
          return canvas;
        };
        const asked = run(detail);
        const marks = allCalls(asked).filter((c) => c.slice(1).some((a) => a === style.raisedBlockWindowColor || a === style.raisedBlockRoofRimColor));
        expect(marks).toHaveLength(0);
        const shadowDrawn = allCalls(asked).some((c) => c.slice(1).includes(style.raisedBlockShadowColor));
        expect(shadowDrawn).toBe(detail.shadow);
        if (detail.shadow) withShadowSeen++;
        // Windows and roof rim make no difference to what is drawn.
        const plain = run({ shadow: detail.shadow });
        expect(allCalls(asked)).toEqual(allCalls(plain));
      }),
      RUNS,
    );
    expect(withShadowSeen).toBeGreaterThan(10);
  });
});

describe("Property 21: the still-layer key changes exactly when a cache-relevant input changes (minimap)", () => {
  const map = townWithBlocks();
  const visible = computeVisibleSet(buildSpatialIndex(map), { minX: -1e4, minY: -1e4, maxX: 1e4, maxY: 1e4 });
  const baseCamera: Camera = {
    centerX: 50,
    centerY: 50,
    zoom: 1.5,
    rotationDegrees: -90,
    viewportWidth: 200,
    viewportHeight: 200,
  };
  const baseDetail = resolveBlockDetail({ shadow: false });

  interface Setup {
    camera: Camera;
    mapVersion: number;
    styleVersion: number;
    pixelRatio: number;
    imagesSignature: string;
    destinationPlaceId: string | undefined;
    remainingRoute: Route | undefined;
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
    remainingRoute: undefined,
    tilt: 35,
    detail: baseDetail,
    position: { x: 50, y: 50, headingDegrees: 0 },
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
        remainingRoute: s.remainingRoute,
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

  type Change = { name: string; below: boolean; above: boolean; apply: (s: Setup, n: number) => Setup };
  const changes: Change[] = [
    { name: "map", below: true, above: true, apply: (s, n) => ({ ...s, mapVersion: s.mapVersion + n }) },
    { name: "style", below: true, above: true, apply: (s, n) => ({ ...s, styleVersion: s.styleVersion + n }) },
    { name: "centre x", below: true, above: true, apply: (s, n) => ({ ...s, camera: { ...s.camera, centerX: s.camera.centerX + n } }) },
    { name: "centre y", below: true, above: true, apply: (s, n) => ({ ...s, camera: { ...s.camera, centerY: s.camera.centerY + n } }) },
    { name: "heading", below: true, above: true, apply: (s, n) => ({ ...s, camera: { ...s.camera, rotationDegrees: s.camera.rotationDegrees - n } }) },
    { name: "zoom", below: true, above: true, apply: (s, n) => ({ ...s, camera: { ...s.camera, zoom: s.camera.zoom + n / 10 } }) },
    { name: "width", below: true, above: true, apply: (s, n) => ({ ...s, camera: { ...s.camera, viewportWidth: s.camera.viewportWidth + n } }) },
    { name: "height", below: true, above: true, apply: (s, n) => ({ ...s, camera: { ...s.camera, viewportHeight: s.camera.viewportHeight + n } }) },
    { name: "pixel ratio", below: true, above: true, apply: (s, n) => ({ ...s, pixelRatio: s.pixelRatio + n }) },
    { name: "pictures", below: true, above: true, apply: (s, n) => ({ ...s, imagesSignature: `pic${n}` }) },
    { name: "tilt", below: true, above: true, apply: (s, n) => ({ ...s, tilt: s.tilt + n }) },
    { name: "block detail", below: true, above: false, apply: (s, n) => ({ ...s, detail: { windows: false, roofRim: false, shadow: n % 2 === 1 } }) },
    { name: "destination", below: false, above: true, apply: (s, n) => ({ ...s, destinationPlaceId: `p${n}` }) },
    { name: "route", below: false, above: false, apply: (s, n) => ({ ...s, remainingRoute: { ...ROUTE, lengthWorldUnits: 100 - n } }) },
    { name: "player position", below: false, above: false, apply: (s, n) => ({ ...s, position: { ...s.position, x: s.position.x + n } }) },
  ];

  it("redraws exactly the groups that read the changed input, and neither for live inputs", () => {
    let redrawsSeen = 0;
    let liveSeen = 0;
    fc.assert(
      fc.property(fc.constantFrom(...changes), fc.integer({ min: 1, max: 9 }), (change, n) => {
        const canvas = new RecordingCanvas();
        const cache = new StillLayerCache();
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
        if (change.name === "block detail" && blockDetailKey(next.detail) === blockDetailKey(base.detail)) return;
        render(canvas, cache, next);
        const after = stamp();
        const redrawn = (i: number): boolean =>
          after[i]!.layer !== first[i]!.layer || after[i]!.clears !== first[i]!.clears;
        expect(redrawn(0), `${change.name} below`).toBe(change.below);
        expect(redrawn(1), `${change.name} above`).toBe(change.above);
        if (change.below || change.above) redrawsSeen++;
        else liveSeen++;
      }),
      RUNS,
    );
    expect(redrawsSeen).toBeGreaterThan(10);
    expect(liveSeen).toBeGreaterThan(3);
  });

  it("through a Minimap, a route or destination change redraws live layers (and the above layer for a destination) only", () => {
    fc.assert(
      fc.property(tiltArb, fc.integer({ min: 1, max: 5 }), (tilt, steps) => {
        const canvas = new RecordingCanvas();
        const view = create({ tilted: true, tiltAngleDegrees: tilt });
        const position: Position = { x: 50, y: 0, headingDegrees: 0 };
        let t = 0;
        draw(view, canvas, { position }, (t += 16));
        const clears = (): number[] => canvas.getLayers().map((l) => l.canvas.clearCount);
        expect(clears()).toEqual([1, 1]);
        for (let i = 1; i <= steps; i++) {
          draw(view, canvas, { position, remainingRoute: { ...ROUTE, lengthWorldUnits: 100 - i } }, (t += 16));
        }
        expect(clears()).toEqual([1, 1]);
        draw(view, canvas, { position, remainingRoute: ROUTE, destinationPlaceId: "p2" }, (t += 16));
        expect(clears()).toEqual([1, 2]);
      }),
      RUNS,
    );
  });
});
