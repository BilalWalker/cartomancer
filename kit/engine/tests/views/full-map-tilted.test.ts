// The tilted full map: the option and its default, the flat calls unchanged, the
// live layers redrawn alone, the still layers redrawn when the key changes.
// **Validates: Requirements 8.1, 8.2, 8.3, 8.4, 8.7, 8.8, 8.9, 11.1, 11.2, 11.3, 7.6**

import { describe, expect, it } from "vitest";
import type { EngineMap, Position, Route } from "../../src/types.js";
import { blockDetailKey, resolveBlockDetail, type ResolvedBlockDetail } from "../../src/views/block-drawing.js";
import type { Camera } from "../../src/views/camera.js";
import type { DrawTiltedMapLayersInput } from "../../src/views/draw-tilted-map-layers.js";
import { FullMap, type FullMapSelection, type FullMapState } from "../../src/views/full-map.js";
import { RecordingCanvas } from "../../src/views/recording-canvas.js";
import {
  drawTiltedMapLayersCached,
  StillLayerCache,
  type StillKeyInputs,
} from "../../src/views/still-layer-cache.js";
import { resolveStyle } from "../../src/views/style.js";
import { projectTilted } from "../../src/views/tilted-projection.js";
import { isViewError } from "../../src/views/view-errors.js";
import { buildSpatialIndex, computeVisibleSet } from "../../src/views/visible-set.js";
import { smallTown } from "./helpers/small-town.js";

const ROUTE: Route = {
  parts: [{ roadId: "r1", direction: "forward", start: { x: 0, y: 0 }, end: { x: 100, y: 0 } }],
  lengthWorldUnits: 100,
  destination: { point: { x: 100, y: 0 } },
};

function at(x: number, y: number): Position {
  return { x, y, headingDegrees: 0 };
}

/** The small town with two raised blocks. */
function townWithBlocks(): EngineMap {
  const map = smallTown();
  map.props.push(
    { id: "b1", kind: "building", x: 20, y: 60, width: 14, height: 10, rotationDegrees: 0 },
    { id: "b2", kind: "tower", x: 82, y: 82, width: 8, height: 8, rotationDegrees: 0 },
  );
  return map;
}

function create(options: Parameters<typeof FullMap.create>[1] = {}, map: EngineMap = townWithBlocks()): FullMap {
  const view = FullMap.create(map, { width: 300, height: 300, ...options });
  if (isViewError(view)) throw new Error(view.message);
  return view;
}

function draw(view: FullMap, canvas: RecordingCanvas, state: FullMapState, t: number): void {
  const result = view.draw(canvas, state, t);
  if (isViewError(result)) throw new Error(result.message);
}

/** Every call of a canvas and its layers, with object arguments (images) replaced by a mark. */
function transcript(canvas: RecordingCanvas): string {
  const flatten = (c: RecordingCanvas): unknown[] =>
    c.getCalls().map((call) => [
      call.op,
      ...call.args.map((a) => (typeof a === "object" && a !== null && !Array.isArray(a) ? "[object]" : a)),
    ]);
  return JSON.stringify([flatten(canvas), ...canvas.getLayers().map((l) => flatten(l.canvas))]);
}

const clears = (canvas: RecordingCanvas): number[] => canvas.getLayers().map((l) => l.canvas.clearCount);

describe("the tilted option of the full map", () => {
  it("is off by default and a flat map ignores the tilt options", () => {
    const plain = new RecordingCanvas();
    const withOptions = new RecordingCanvas();
    const state: FullMapState = { position: at(10, 0), remainingRoute: ROUTE, destinationPlaceId: "p2" };
    draw(create(), plain, state, 0);
    draw(
      create({
        tilted: false,
        tiltAngleDegrees: 5,
        blockDetail: { windows: true, roofRim: true, shadow: true },
      }),
      withOptions,
      state,
      0,
    );
    expect(transcript(withOptions)).toBe(transcript(plain));
    expect(plain.getCalls().length).toBeGreaterThan(0);
  });

  it("draws raised blocks through two cached layers and the live layers on the canvas", () => {
    const canvas = new RecordingCanvas();
    const view = create({ tilted: true });
    const notices = view.draw(canvas, { position: at(10, 0), remainingRoute: ROUTE }, 0);
    if (isViewError(notices)) throw new Error(notices.message);
    expect(notices.drew).toBe(true);
    expect(notices.notices.filter((n) => n.message.includes("Nothing was drawn"))).toEqual([]);
    expect(canvas.getLayers()).toHaveLength(2);
    expect(canvas.findCalls("drawImage")).toHaveLength(2);
    // Walls and roofs are in the Below layer: the Below layer fills in the side and top colours.
    const style = resolveStyle(townWithBlocks().style).resolved;
    const fills = canvas.getLayers()[0]!.canvas.findCalls("setFillColor").map((c) => c.args[0]);
    expect(fills).toContain(style.raisedBlockTopColor);
    expect(fills).toContain(style.raisedBlockSideColor);
  });

  it("keeps world north up the screen whatever is done to the camera", () => {
    const view = create({ tilted: true });
    expect(view.getCamera().rotationDegrees).toBe(0);
    view.pan(30, -20);
    view.zoomAt({ x: 150, y: 150 }, 1.2);
    view.fit();
    view.follow();
    expect(view.getCamera().rotationDegrees).toBe(0);
  });

  it("returns a plain view error for a tilt angle out of range", () => {
    for (const bad of [10, 19.9, 70.1, 90, Number.NaN, Number.POSITIVE_INFINITY]) {
      const view = FullMap.create(townWithBlocks(), { tilted: true, tiltAngleDegrees: bad });
      expect(isViewError(view), String(bad)).toBe(true);
      if (isViewError(view)) expect(view.message).toMatch(/tilt angle/);
    }
    expect(isViewError(FullMap.create(townWithBlocks(), { tilted: true, tiltAngleDegrees: 20 }))).toBe(false);
    expect(isViewError(FullMap.create(townWithBlocks(), { tilted: true, tiltAngleDegrees: 70 }))).toBe(false);
  });

  it("shows the whole map on the first view, and again after fit, and the zoom limits allow it", () => {
    const view = create({ tilted: true });
    const corners = [
      { x: 0, y: 0 },
      { x: 100, y: 0 },
      { x: 100, y: 100 },
      { x: 0, y: 100 },
    ];
    const inside = (camera: Camera): void => {
      for (const corner of corners) {
        const s = projectTilted(corner, 0, 35, camera);
        expect(isViewError(s)).toBe(false);
        if (isViewError(s)) continue;
        expect(s.x).toBeGreaterThanOrEqual(0);
        expect(s.x).toBeLessThanOrEqual(camera.viewportWidth);
        expect(s.y).toBeGreaterThanOrEqual(0);
        expect(s.y).toBeLessThanOrEqual(camera.viewportHeight);
      }
    };
    inside(view.getCamera());
    view.pan(80, 80);
    view.zoomAt({ x: 10, y: 10 }, 3);
    expect(isViewError(view.fit())).toBe(false);
    inside(view.getCamera());
    expect(view.getCamera().zoom).toBeGreaterThanOrEqual(view.getZoomLimits().min);
  });

  it("refuses a tap on the map for now, sets no destination, and still selects a place by its identifier", () => {
    const chosen: FullMapSelection[] = [];
    const view = create({ tilted: true, onSelect: undefined, engine: undefined });
    const refused = view.select({ x: 150, y: 150 });
    expect(isViewError(refused)).toBe(true);
    if (isViewError(refused)) expect(refused.message).toMatch(/tilted map/);
    const handled = FullMap.create(townWithBlocks(), {
      tilted: true,
      width: 300,
      height: 300,
      onSelect: (s) => chosen.push(s),
    });
    if (isViewError(handled)) throw new Error(handled.message);
    expect(isViewError(handled.select({ x: 150, y: 150 }))).toBe(true);
    expect(chosen).toEqual([]);
    expect(isViewError(handled.selectPlace("p1"))).toBe(false);
    expect(chosen).toEqual([{ kind: "place", placeId: "p1" }]);
  });
});

describe("the options of the raised blocks reach the drawing", () => {
  const calls = (detail: object): number => {
    const canvas = new RecordingCanvas();
    draw(create({ tilted: true, blockDetail: detail }), canvas, { position: at(10, 0) }, 0);
    return canvas.getLayers()[0]!.canvas.getCalls().length;
  };

  it("adds drawing calls for each option that is on, and none for an empty detail", () => {
    const none = calls({});
    expect(calls({ windows: false, roofRim: false, shadow: false })).toBe(none);
    expect(calls({ windows: true })).toBeGreaterThan(none);
    expect(calls({ roofRim: true })).toBeGreaterThan(none);
    expect(calls({ shadow: true })).toBeGreaterThan(none);
  });

  it("draws the shadows after the road fills and before the route line", () => {
    const canvas = new RecordingCanvas();
    const map = townWithBlocks();
    const style = resolveStyle(map.style).resolved;
    draw(create({ tilted: true, blockDetail: { shadow: true } }), canvas, { position: at(10, 0), remainingRoute: ROUTE }, 0);
    const below = canvas.getLayers()[0]!.canvas.getCalls();
    const shadowAt = below.findIndex((c) => c.op === "setFillColor" && c.args[0] === style.raisedBlockShadowColor);
    const lastRoadFill = below.reduce(
      (last, c, i) => (c.op === "setStrokeColor" && c.args[0] === style.roadColors.main ? i : last),
      -1,
    );
    expect(lastRoadFill).toBeGreaterThanOrEqual(0);
    expect(shadowAt).toBeGreaterThan(lastRoadFill);
    // The route line is drawn on the canvas, in the live layer, so after the Below layer is drawn.
    const live = canvas.getCalls();
    const blit = live.findIndex((c) => c.op === "drawImage");
    const routeAt = live.findIndex((c) => c.op === "setStrokeColor" && c.args[0] === style.routeLineColor);
    expect(blit).toBeGreaterThanOrEqual(0);
    expect(routeAt).toBeGreaterThan(blit);
  });
});

describe("the still layers of the tilted full map", () => {
  it("redraws only the live layers when the route, the player or the destination point changes", () => {
    const canvas = new RecordingCanvas();
    const view = create({ tilted: true });
    let t = 0;
    const frame = (state: FullMapState): void => draw(view, canvas, state, (t += 16));
    frame({ position: at(0, 0) });
    expect(clears(canvas)).toEqual([1, 1]);
    frame({ position: at(5, 0), remainingRoute: ROUTE });
    frame({ position: at(9, 0), remainingRoute: { ...ROUTE, lengthWorldUnits: 91 } });
    frame({ position: at(9, 1) });
    expect(clears(canvas)).toEqual([1, 1]);
    expect(canvas.findCalls("drawImage")).toHaveLength(2 * 4);
  });

  it("redraws the still layers when the camera changes", () => {
    const canvas = new RecordingCanvas();
    const view = create({ tilted: true });
    let t = 0;
    draw(view, canvas, { position: at(0, 0) }, (t += 16));
    view.pan(10, 0);
    draw(view, canvas, { position: at(0, 0) }, (t += 16));
    expect(clears(canvas)).toEqual([2, 2]);
    view.zoomAt({ x: 100, y: 100 }, 1.1);
    draw(view, canvas, { position: at(0, 0) }, (t += 16));
    expect(clears(canvas)).toEqual([3, 3]);
  });

  describe("with the key of the tilt and the block detail", () => {
    const map = townWithBlocks();
    const style = resolveStyle(map.style).resolved;
    const camera: Camera = {
      centerX: 50,
      centerY: 50,
      zoom: 1.5,
      rotationDegrees: 0,
      viewportWidth: 300,
      viewportHeight: 300,
    };
    const visible = computeVisibleSet(buildSpatialIndex(map), { minX: -1e4, minY: -1e4, maxX: 1e4, maxY: 1e4 });
    const none = resolveBlockDetail(undefined);
    const input = (tilt: number, detail: ResolvedBlockDetail): DrawTiltedMapLayersInput => ({
      map,
      style,
      camera,
      visible,
      position: at(10, 0),
      tiltAngleDegrees: tilt,
      blockDetail: detail,
    });
    const keys = (tilt: number, detail: ResolvedBlockDetail): StillKeyInputs => ({
      mapVersion: 1,
      styleVersion: 1,
      camera,
      pixelRatio: 1,
      imagesSignature: "",
      tiltAngleDegrees: tilt,
      blockDetailKey: blockDetailKey(detail),
    });

    it("keeps the layers while the key is the same and redraws them for a new tilt or a new detail option", () => {
      const canvas = new RecordingCanvas();
      const cache = new StillLayerCache();
      const run = (tilt: number, detail: ResolvedBlockDetail): void => {
        drawTiltedMapLayersCached(canvas, input(tilt, detail), cache, keys(tilt, detail), true);
      };
      run(35, none);
      expect(clears(canvas)).toEqual([1, 1]);
      run(35, none);
      expect(clears(canvas)).toEqual([1, 1]);
      // A new tilt changes what both layers show.
      run(50, none);
      expect(clears(canvas)).toEqual([2, 2]);
      // A block detail option changes the blocks, which are in the Below layer.
      run(50, { windows: true, roofRim: false, shadow: false });
      expect(clears(canvas)).toEqual([3, 2]);
      run(50, { windows: true, roofRim: false, shadow: false });
      expect(clears(canvas)).toEqual([3, 2]);
      run(50, { windows: true, roofRim: true, shadow: false });
      expect(clears(canvas)).toEqual([4, 2]);
      run(50, { windows: true, roofRim: true, shadow: true });
      expect(clears(canvas)).toEqual([5, 2]);
    });

    it("draws nothing and says so for a tilt angle that cannot be used", () => {
      const canvas = new RecordingCanvas();
      const notices = drawTiltedMapLayersCached(canvas, input(5, none), new StillLayerCache(), keys(5, none), true);
      expect(notices).toHaveLength(1);
      expect(notices[0]!.message).toMatch(/Nothing was drawn/);
      expect(canvas.getCalls()).toEqual([]);
    });
  });
});
