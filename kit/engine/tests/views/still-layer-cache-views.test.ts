// The still-layer cache in the Full_Map and the Minimap, on the Recording_Canvas.
// **Validates: Requirements 30.1, 30.5, 30.6, 30.7, 30.9, 30.10, 30.14, 30.15, 30.16, 30.17**

import { describe, expect, it } from "vitest";
import type { EngineMap, Position, Route } from "../../src/types.js";
import { FullMap, type FullMapState } from "../../src/views/full-map.js";
import { Minimap, type MinimapState } from "../../src/views/minimap.js";
import { mountFullMap, mountMinimap } from "../../src/views/mount.js";
import { RecordingCanvas } from "../../src/views/recording-canvas.js";
import { TiltedView } from "../../src/views/tilted-view.js";
import { isViewError, type Notice } from "../../src/views/view-errors.js";
import { smallTown } from "./helpers/small-town.js";
import { FakeDestinationEngine, FakeInputCanvas, makeStandIns } from "./helpers/stand-ins.js";

const OFF = "The still-layer cache is off";

const ROUTE: Route = {
  parts: [{ roadId: "r1", direction: "forward", start: { x: 0, y: 0 }, end: { x: 100, y: 0 } }],
  lengthWorldUnits: 100,
  destination: { point: { x: 100, y: 0 } },
};

function at(x: number, y: number): Position {
  return { x, y, headingDegrees: 0 };
}

function fullMap(map: EngineMap = smallTown(), width = 200, height = 200): FullMap {
  const view = FullMap.create(map, { width, height });
  if (isViewError(view)) throw new Error(view.message);
  return view;
}

function minimap(): Minimap {
  const view = Minimap.create(smallTown(), { width: 120, height: 120 });
  if (isViewError(view)) throw new Error(view.message);
  return view;
}

function drawFull(view: FullMap, canvas: RecordingCanvas, state: FullMapState, t: number) {
  const result = view.draw(canvas, state, t);
  if (isViewError(result)) throw new Error(result.message);
  return result;
}

function drawMini(view: Minimap, canvas: RecordingCanvas, state: MinimapState, t: number) {
  const result = view.draw(canvas, state, t);
  if (isViewError(result)) throw new Error(result.message);
  return result;
}

const blits = (canvas: RecordingCanvas): number => canvas.findCalls("drawImage").length;
const cacheOff = (notices: Notice[]): Notice[] => notices.filter((n) => n.message.startsWith(OFF));
const clears = (canvas: RecordingCanvas): number[] => canvas.getLayers().map((l) => l.canvas.clearCount);

describe("Full_Map with the still-layer cache", () => {
  it("draws Below blit, route, Above blit, player, with the blit at (0, 0) and the right size", () => {
    for (const ratio of [1, 2, 1.5]) {
      const canvas = new RecordingCanvas();
      canvas.setPixelRatio(ratio);
      const view = fullMap(smallTown(), 201, 150);
      drawFull(view, canvas, { position: at(10, 0), remainingRoute: ROUTE, destinationPlaceId: "p2" }, 0);
      const [below, above] = canvas.getLayers();
      const calls = canvas.getCalls();
      const blitIndexes = calls.map((c, i) => (c.op === "drawImage" ? i : -1)).filter((i) => i >= 0);
      expect(blitIndexes).toHaveLength(2);
      const [b0, b1] = blitIndexes as [number, number];
      expect(calls[b0]!.args).toEqual([
        below!.image,
        0,
        0,
        below!.pixelWidth / ratio,
        below!.pixelHeight / ratio,
      ]);
      expect(calls[b1]!.args[0]).toBe(above!.image);
      expect(calls[b1]!.args.slice(1, 3)).toEqual([0, 0]);
      expect(below!.pixelWidth).toBe(Math.round(201 * ratio));
      expect(below!.pixelHeight).toBe(Math.round(150 * ratio));
      // The route line and the destination marker lie between the blits, the player marker after.
      expect(b1 - b0).toBeGreaterThan(1);
      expect(calls.length - 1 - b1).toBeGreaterThan(0);
    }
  });

  it("builds each layer once over many frames with a moving player and a still camera", () => {
    const canvas = new RecordingCanvas();
    const view = fullMap();
    const frames = 30;
    let layerCalls = 0;
    for (let i = 0; i < frames; i++) {
      const before = canvas.getCalls().length;
      const result = drawFull(view, canvas, { position: at(i, 0), remainingRoute: ROUTE }, i * 16);
      expect(result.drew).toBe(true);
      // The live layers are drawn in every painted frame.
      expect(canvas.getCalls().length - before).toBeGreaterThan(2);
      if (i === 0) layerCalls = canvas.getLayers().reduce((n, l) => n + l.canvas.getCalls().length, 0);
    }
    expect(canvas.getLayers()).toHaveLength(2);
    expect(clears(canvas)).toEqual([1, 1]);
    expect(canvas.getLayers().reduce((n, l) => n + l.canvas.getCalls().length, 0)).toBe(layerCalls);
    expect(layerCalls).toBeGreaterThan(0);
    expect(blits(canvas)).toBe(2 * frames);
  });

  it("rebuilds on each key change and only the Above layer on a new destination place", () => {
    const canvas = new RecordingCanvas();
    const view = fullMap();
    let t = 0;
    const frame = (x: number, destinationPlaceId?: string): void => {
      drawFull(view, canvas, { position: at(x, 0), destinationPlaceId }, (t += 16));
    };
    frame(0);
    expect(clears(canvas)).toEqual([1, 1]);
    frame(1);
    expect(clears(canvas)).toEqual([1, 1]);
    frame(2, "p1");
    expect(clears(canvas)).toEqual([1, 2]);
    view.zoomAt({ x: 100, y: 100 }, 1.5);
    frame(3, "p1");
    expect(clears(canvas)).toEqual([2, 3]);
    view.pan(10, 0);
    frame(4, "p1");
    expect(clears(canvas)).toEqual([3, 4]);
    expect(view.setMap(smallTown())).toBeUndefined();
    frame(5, "p1");
    expect(clears(canvas)).toEqual([4, 5]);
    expect(canvas.getLayers()).toHaveLength(2);
  });

  it("draws directly while following and builds once in the first still frame", () => {
    const canvas = new RecordingCanvas();
    const view = fullMap();
    view.follow();
    for (let i = 0; i < 5; i++) drawFull(view, canvas, { position: at(10 + i, 10) }, i * 16);
    expect(canvas.getLayers()).toHaveLength(0);
    expect(blits(canvas)).toBe(0);
    view.pan(5, 5);
    expect(view.isFollowing()).toBe(false);
    drawFull(view, canvas, { position: at(20, 10) }, 100);
    expect(canvas.getLayers()).toHaveLength(2);
    expect(clears(canvas)).toEqual([1, 1]);
    expect(blits(canvas)).toBe(2);
  });

  it("reports the same Notices on the build frame and on a hit frame", () => {
    const map = smallTown();
    map.roads[1]!.width = 0;
    const canvas = new RecordingCanvas();
    const view = fullMap(map);
    const first = drawFull(view, canvas, { position: at(0, 0) }, 0);
    const second = drawFull(view, canvas, { position: at(5, 0) }, 16);
    expect(clears(canvas)).toEqual([1, 1]);
    expect(first.notices.some((n) => n.message.includes('"r2"'))).toBe(true);
    expect(second.notices).toEqual(first.notices);
  });

  it("replaces and releases both layers on a resize and on a new pixel ratio", () => {
    const canvas = new RecordingCanvas();
    const view = fullMap();
    drawFull(view, canvas, { position: at(0, 0) }, 0);
    view.resize(300, 200);
    drawFull(view, canvas, { position: at(0, 0) }, 16);
    expect(canvas.getLayers()).toHaveLength(4);
    expect(canvas.getLayers().map((l) => l.released)).toEqual([true, true, false, false]);
    expect(canvas.getLayers()[2]!.pixelWidth).toBe(300);
    canvas.setPixelRatio(2);
    view.resize(300, 200);
    drawFull(view, canvas, { position: at(0, 0) }, 32);
    expect(canvas.getLayers()).toHaveLength(6);
    expect(canvas.getLayers().map((l) => l.released)).toEqual([true, true, true, true, false, false]);
    expect(canvas.getLayers()[4]!.pixelWidth).toBe(600);
  });

  it("releases both layers on release()", () => {
    const canvas = new RecordingCanvas();
    const view = fullMap();
    drawFull(view, canvas, { position: at(0, 0) }, 0);
    view.release();
    expect(canvas.getLayers().every((l) => l.released)).toBe(true);
  });

  it("draws directly with one Notice when layers are refused, and tries again after a key change", () => {
    const canvas = new RecordingCanvas();
    canvas.failLayers(true);
    const view = fullMap();
    const first = drawFull(view, canvas, { position: at(0, 0) }, 0);
    expect(cacheOff(first.notices)).toHaveLength(1);
    expect(blits(canvas)).toBe(0);
    expect(canvas.getCalls().length).toBeGreaterThan(5);
    const second = drawFull(view, canvas, { position: at(3, 0) }, 16);
    expect(cacheOff(second.notices)).toHaveLength(0);
    view.zoomAt({ x: 100, y: 100 }, 1.5);
    const third = drawFull(view, canvas, { position: at(3, 0) }, 32);
    expect(cacheOff(third.notices)).toHaveLength(1);
    canvas.failLayers(false);
    view.zoomAt({ x: 100, y: 100 }, 1.2);
    const fourth = drawFull(view, canvas, { position: at(3, 0) }, 48);
    expect(cacheOff(fourth.notices)).toHaveLength(0);
    expect(blits(canvas)).toBe(2);
  });

  it("makes no call at all, layer calls included, when nothing changed", () => {
    const canvas = new RecordingCanvas();
    const view = fullMap();
    drawFull(view, canvas, { position: at(0, 0), remainingRoute: ROUTE }, 0);
    const main = canvas.getCalls().length;
    const layers = canvas.getLayers().map((l) => l.canvas.getCalls().length);
    const again = drawFull(view, canvas, { position: at(0, 0), remainingRoute: ROUTE }, 16);
    expect(again.drew).toBe(false);
    expect(canvas.getCalls().length).toBe(main);
    expect(canvas.getLayers().map((l) => l.canvas.getCalls().length)).toEqual(layers);
    expect(canvas.getLayers()).toHaveLength(2);
    expect(clears(canvas)).toEqual([1, 1]);
  });
});

describe("Minimap with the still-layer cache", () => {
  it("draws Below blit, route, Above blit, player and sizes the blit by the ratio", () => {
    for (const ratio of [1, 2, 1.5]) {
      const canvas = new RecordingCanvas();
      canvas.setPixelRatio(ratio);
      const view = minimap();
      drawMini(view, canvas, { position: at(50, 0), remainingRoute: ROUTE, destinationPlaceId: "p1" }, 0);
      const [below, above] = canvas.getLayers();
      const calls = canvas.getCalls();
      const idx = calls.map((c, i) => (c.op === "drawImage" ? i : -1)).filter((i) => i >= 0);
      expect(idx).toHaveLength(2);
      expect(calls[idx[0]!]!.args).toEqual([
        below!.image,
        0,
        0,
        below!.pixelWidth / ratio,
        below!.pixelHeight / ratio,
      ]);
      expect(calls[idx[1]!]!.args[0]).toBe(above!.image);
      expect(idx[1]! - idx[0]!).toBeGreaterThan(1);
      expect(calls.length - 1 - idx[1]!).toBeGreaterThan(0);
    }
  });

  it("draws directly while Settling and builds in the frame in which it comes to rest", () => {
    const canvas = new RecordingCanvas();
    const view = minimap();
    drawMini(view, canvas, { position: at(10, 10) }, 0);
    expect(clears(canvas)).toEqual([1, 1]);
    let t = 16;
    const first = drawMini(view, canvas, { position: at(60, 10) }, t);
    expect(first.drew).toBe(true);
    expect(blits(canvas)).toBe(2); // only the first frame's blits so far
    expect(clears(canvas)).toEqual([1, 1]);
    let builtAt = -1;
    for (let i = 0; i < 200 && builtAt < 0; i++) {
      t += 100;
      const before = blits(canvas);
      drawMini(view, canvas, { position: at(60, 10) }, t);
      if (blits(canvas) > before) builtAt = i;
    }
    expect(builtAt).toBeGreaterThan(0);
    expect(canvas.getLayers()).toHaveLength(2);
    expect(clears(canvas)).toEqual([2, 2]);
    // At rest and unchanged: a frame that is not due makes no call.
    const main = canvas.getCalls().length;
    const again = drawMini(view, canvas, { position: at(60, 10) }, t + 50);
    expect(again.drew).toBe(false);
    expect(canvas.getCalls().length).toBe(main);
  });

  it("hits the cache when only the route or the destination changes", () => {
    const canvas = new RecordingCanvas();
    const view = minimap();
    drawMini(view, canvas, { position: at(10, 10) }, 0);
    drawMini(view, canvas, { position: at(10, 10), remainingRoute: ROUTE }, 16);
    expect(clears(canvas)).toEqual([1, 1]);
    drawMini(view, canvas, { position: at(10, 10), remainingRoute: ROUTE, destinationPlaceId: "p2" }, 32);
    expect(clears(canvas)).toEqual([1, 2]);
  });

  it("releases both layers and keeps one Notice when layers are refused", () => {
    const canvas = new RecordingCanvas();
    const view = minimap();
    drawMini(view, canvas, { position: at(10, 10) }, 0);
    view.release();
    expect(canvas.getLayers().every((l) => l.released)).toBe(true);
    const refused = new RecordingCanvas();
    refused.failLayers(true);
    const other = minimap();
    const first = drawMini(other, refused, { position: at(10, 10) }, 0);
    expect(cacheOff(first.notices)).toHaveLength(1);
    expect(blits(refused)).toBe(0);
  });
});

describe("Tilted_View and the mount", () => {
  it("makes no createLayer call in the Tilted_View", () => {
    const canvas = new RecordingCanvas();
    const view = TiltedView.create(smallTown(), { width: 200, height: 200 });
    if (isViewError(view)) throw new Error(view.message);
    const result = view.draw(canvas, { position: at(50, 50), remainingRoute: ROUTE }, 0);
    expect(isViewError(result)).toBe(false);
    expect(canvas.getLayers()).toHaveLength(0);
    expect(blits(canvas)).toBe(0);
  });

  it("uses the layer service of the mount and releases every layer on destroy()", () => {
    const mounts = [
      (s: ReturnType<typeof makeStandIns>) => mountFullMap(new FakeInputCanvas(), new FakeDestinationEngine(), { services: s.services }),
      (s: ReturnType<typeof makeStandIns>) => mountMinimap(new FakeInputCanvas(), new FakeDestinationEngine(), { services: s.services }),
    ];
    for (const mount of mounts) {
      const stand = makeStandIns({ pixelRatio: 2 });
      const handle = mount(stand);
      if (isViewError(handle)) throw new Error(handle.message);
      stand.scheduler.runFrame(0);
      expect(stand.layers.made).toHaveLength(2);
      expect(stand.layers.live).toBe(2);
      expect(stand.layers.made[0]!.width).toBe(400);
      handle.destroy();
      expect(stand.layers.live).toBe(0);
    }
  });

  it("creates no layer when the canvas has no size", () => {
    const stand = makeStandIns();
    const handle = mountFullMap(new FakeInputCanvas(0, 0), new FakeDestinationEngine(), { services: stand.services });
    if (!isViewError(handle)) {
      stand.scheduler.runFrame(0);
      handle.destroy();
    }
    expect(stand.layers.made).toHaveLength(0);
  });
});
