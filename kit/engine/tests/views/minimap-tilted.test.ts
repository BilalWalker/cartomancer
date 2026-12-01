// The tilted minimap: the options and their defaults, the flat calls unchanged,
// route, player and place markers present, only the live layers redrawn when the
// route changes, the 40 by 40 rule and the block detail the minimap honours.
// **Validates: Requirements 10.1, 10.2, 10.3, 10.4, 10.5, 10.6, 11.1, 11.2, 11.3, 7.6**

import { describe, expect, it } from "vitest";
import type { EngineMap, Position, Route } from "../../src/types.js";
import { Minimap, type MinimapState } from "../../src/views/minimap.js";
import { RecordingCanvas } from "../../src/views/recording-canvas.js";
import { resolveStyle } from "../../src/views/style.js";
import { isViewError } from "../../src/views/view-errors.js";
import { smallTown } from "./helpers/small-town.js";

const ROUTE: Route = {
  parts: [{ roadId: "r1", direction: "forward", start: { x: 0, y: 0 }, end: { x: 100, y: 0 } }],
  lengthWorldUnits: 100,
  destination: { point: { x: 100, y: 0 } },
};

function at(x: number, y: number): Position {
  return { x, y, headingDegrees: 0 };
}

function townWithBlocks(): EngineMap {
  const map = smallTown();
  map.props.push(
    { id: "b1", kind: "building", x: 20, y: 60, width: 14, height: 10, rotationDegrees: 0 },
    { id: "b2", kind: "tower", x: 82, y: 82, width: 8, height: 8, rotationDegrees: 0 },
  );
  return map;
}

function create(options: Parameters<typeof Minimap.create>[1] = {}, map: EngineMap = townWithBlocks()): Minimap {
  const view = Minimap.create(map, options);
  if (isViewError(view)) throw new Error(view.message);
  return view;
}

function draw(view: Minimap, canvas: RecordingCanvas, state: MinimapState, t: number): string[] {
  const result = view.draw(canvas, state, t);
  if (isViewError(result)) throw new Error(result.message);
  return result.notices.map((n) => n.message);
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

const style = resolveStyle(townWithBlocks().style).resolved;

describe("the tilted option of the minimap", () => {
  it("is off by default and a flat minimap ignores the tilt options", () => {
    const plain = new RecordingCanvas();
    const withOptions = new RecordingCanvas();
    const state: MinimapState = { position: at(50, 0), remainingRoute: ROUTE, destinationPlaceId: "p2" };
    draw(create(), plain, state, 0);
    draw(
      create({ tilted: false, tiltAngleDegrees: 5, blockDetail: { windows: true, roofRim: true, shadow: true } }),
      withOptions,
      state,
      0,
    );
    expect(transcript(withOptions)).toBe(transcript(plain));
    expect(plain.getCalls().length).toBeGreaterThan(0);
  });

  it("returns a plain view error for a tilt angle out of range", () => {
    for (const bad of [10, 19.9, 70.1, 90, Number.NaN, Number.POSITIVE_INFINITY]) {
      const view = Minimap.create(townWithBlocks(), { tilted: true, tiltAngleDegrees: bad });
      expect(isViewError(view), String(bad)).toBe(true);
      if (isViewError(view)) expect(view.message).toMatch(/tilt angle/);
    }
    expect(isViewError(Minimap.create(townWithBlocks(), { tilted: true, tiltAngleDegrees: 20 }))).toBe(false);
    expect(isViewError(Minimap.create(townWithBlocks(), { tilted: true, tiltAngleDegrees: 70 }))).toBe(false);
  });

  it("keeps the heading-up camera and the round clip and rim as the flat minimap has them", () => {
    const flat = new RecordingCanvas();
    const tilted = new RecordingCanvas();
    const state: MinimapState = { position: { x: 50, y: 0, headingDegrees: 30 } };
    const flatView = create();
    const tiltedView = create({ tilted: true });
    draw(flatView, flat, state, 0);
    draw(tiltedView, tilted, state, 0);
    expect(tiltedView.getCamera()).toEqual(flatView.getCamera());
    expect(tilted.findCalls("clip")).toHaveLength(1);
    expect(tilted.findCalls("arc")[0]!.args).toEqual(flat.findCalls("arc")[0]!.args);
  });
});

describe("what the tilted minimap draws", () => {
  it("draws the route line, the player marker and the place markers", () => {
    const canvas = new RecordingCanvas();
    draw(create({ tilted: true }), canvas, { position: at(50, 0), remainingRoute: ROUTE }, 0);
    expect(canvas.getLayers()).toHaveLength(2);
    const live = canvas.getCalls();
    expect(live.some((c) => c.op === "setStrokeColor" && c.args[0] === style.routeLineColor)).toBe(true);
    expect(live.some((c) => c.op === "setFillColor" && c.args[0] === style.playerMarkerColor)).toBe(true);
    const above = canvas.getLayers()[1]!.canvas;
    expect(above.findCalls("arc").length).toBeGreaterThanOrEqual(1);
    const below = canvas.getLayers()[0]!.canvas.findCalls("setFillColor").map((c) => c.args[0]);
    expect(below).toContain(style.raisedBlockTopColor);
    expect(below).toContain(style.raisedBlockSideColor);
  });

  it("draws shadows only when asked, and never window rows or a roof rim", () => {
    const belowFills = (detail: object): unknown[] => {
      const canvas = new RecordingCanvas();
      draw(create({ tilted: true, blockDetail: detail }), canvas, { position: at(50, 0) }, 0);
      return canvas.getLayers()[0]!.canvas.findCalls("setFillColor").map((c) => c.args[0]);
    };
    const calls = (detail: object): number => {
      const canvas = new RecordingCanvas();
      draw(create({ tilted: true, blockDetail: detail }), canvas, { position: at(50, 0) }, 0);
      return canvas.getLayers()[0]!.canvas.getCalls().length;
    };
    const none = calls({});
    expect(calls({ windows: true, roofRim: true })).toBe(none);
    expect(belowFills({})).not.toContain(style.raisedBlockShadowColor);
    expect(belowFills({ windows: true, roofRim: true })).not.toContain(style.raisedBlockWindowColor);
    expect(belowFills({ shadow: true })).toContain(style.raisedBlockShadowColor);
    expect(calls({ shadow: true })).toBeGreaterThan(none);
  });

  it("keeps the 40 by 40 rule and its notice", () => {
    for (const [w, h] of [[39, 200], [200, 39], [1, 1]]) {
      const canvas = new RecordingCanvas();
      const notices = draw(create({ tilted: true, width: w, height: h }), canvas, { position: at(50, 0) }, 0);
      expect(canvas.findCalls("arc")).toHaveLength(0);
      expect(notices.some((m) => m.includes("at least 40 by 40 CSS pixels"))).toBe(true);
    }
    const canvas = new RecordingCanvas();
    const notices = draw(create({ tilted: true, width: 40, height: 40 }), canvas, { position: at(50, 0) }, 0);
    expect(canvas.findCalls("arc").length).toBeGreaterThan(0);
    expect(notices.some((m) => m.includes("at least 40 by 40"))).toBe(false);
  });
});

describe("the still layers of the tilted minimap", () => {
  it("redraws only the live layers when the route or the destination changes", () => {
    const canvas = new RecordingCanvas();
    const view = create({ tilted: true });
    let t = 0;
    const frame = (state: MinimapState): void => void draw(view, canvas, state, (t += 16));
    frame({ position: at(50, 0) });
    expect(clears(canvas)).toEqual([1, 1]);
    frame({ position: at(50, 0), remainingRoute: ROUTE });
    frame({ position: at(50, 0), remainingRoute: { ...ROUTE, lengthWorldUnits: 91 } });
    expect(clears(canvas)).toEqual([1, 1]);
    expect(canvas.findCalls("drawImage")).toHaveLength(2 * 3);
  });

  it("redraws the still layers when the player moves, since the camera follows", () => {
    const canvas = new RecordingCanvas();
    const view = create({ tilted: true, smoothingDurationMs: 1, reducedMotion: true });
    draw(view, canvas, { position: at(50, 0) }, 16);
    draw(view, canvas, { position: at(60, 0) }, 32);
    expect(clears(canvas)).toEqual([2, 2]);
  });
});
