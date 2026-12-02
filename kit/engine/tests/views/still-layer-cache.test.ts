import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import type { EngineMap, Position, Route } from "../../src/types.js";
import type { Camera } from "../../src/views/camera.js";
import {
  drawMapLayers,
  drawPlayerLayer,
  drawRouteOverlay,
  type DrawMapLayersInput,
} from "../../src/views/draw-map-layers.js";
import { RecordingCanvas, type RecordedCall } from "../../src/views/recording-canvas.js";
import {
  drawMapLayersCached,
  StillLayerCache,
  type StillKeyInputs,
} from "../../src/views/still-layer-cache.js";
import { DEFAULT_STYLE } from "../../src/views/style.js";
import type { VisibleSet } from "../../src/views/visible-set.js";
import { expandLayers } from "./helpers/expand-layers.js";
import { smallTown } from "./helpers/small-town.js";

const STYLES = [DEFAULT_STYLE, { ...DEFAULT_STYLE, groundColor: "#112233" }];

function mapOf(index: number): EngineMap {
  const map = smallTown();
  if (index === 1) {
    map.places.push({ id: "p3", name: "Mill", category: "shop", x: 10, y: 90 });
  }
  return map;
}

function visibleOf(map: EngineMap): VisibleSet {
  return {
    roadIds: new Set(map.roads.map((r) => r.id)),
    blockedAreaIds: new Set(map.blockedAreas.map((a) => a.id)),
    propIds: new Set(map.props.map((p) => p.id)),
    placeIds: new Set(map.places.map((p) => p.id)),
    roadsTested: map.roads.length,
  };
}

function routeOf(length: number): Route | undefined {
  if (length === 0) return undefined;
  return {
    parts: Array.from({ length }, (_, i) => ({
      roadId: `r${i + 1}`,
      direction: "forward" as const,
      start: { x: 10 * i, y: 0 },
      end: { x: 10 * (i + 1), y: 0 },
    })),
    lengthWorldUnits: 10 * length,
    destination: { point: { x: 10 * length, y: 0 } },
  };
}

/** Everything one painted frame depends on. */
interface Frame {
  mapIndex: number;
  styleIndex: number;
  camera: Camera;
  ratio: number;
  signature: string;
  destinationPlaceId: string | undefined;
  position: Position;
  routeLength: number;
}

function inputOf(frame: Frame): DrawMapLayersInput {
  const map = mapOf(frame.mapIndex);
  return {
    map,
    style: STYLES[frame.styleIndex]!,
    camera: frame.camera,
    visible: visibleOf(map),
    remainingRoute: routeOf(frame.routeLength),
    position: frame.position,
    destinationPlaceId: frame.destinationPlaceId,
  };
}

function keysOf(frame: Frame): StillKeyInputs {
  return {
    mapVersion: frame.mapIndex,
    styleVersion: frame.styleIndex,
    camera: frame.camera,
    pixelRatio: frame.ratio,
    imagesSignature: frame.signature,
    destinationPlaceId: frame.destinationPlaceId,
  };
}

const cameraArb: fc.Arbitrary<Camera> = fc.record({
  centerX: fc.double({ min: 0, max: 100, noNaN: true }),
  centerY: fc.double({ min: 0, max: 100, noNaN: true }),
  zoom: fc.double({ min: 0.5, max: 8, noNaN: true }),
  rotationDegrees: fc.double({ min: -360, max: 360, noNaN: true }),
  viewportWidth: fc.integer({ min: 100, max: 400 }),
  viewportHeight: fc.integer({ min: 100, max: 400 }),
});

const positionArb: fc.Arbitrary<Position> = fc.record({
  x: fc.double({ min: 0, max: 100, noNaN: true }),
  y: fc.double({ min: 0, max: 100, noNaN: true }),
  headingDegrees: fc.double({ min: -360, max: 360, noNaN: true }),
});

const frameArb: fc.Arbitrary<Frame> = fc.record({
  mapIndex: fc.integer({ min: 0, max: 1 }),
  styleIndex: fc.integer({ min: 0, max: 1 }),
  camera: cameraArb,
  ratio: fc.constantFrom(1, 1.5, 2),
  signature: fc.constantFrom("", "a"),
  destinationPlaceId: fc.constantFrom(undefined, "p1", "p2"),
  position: positionArb,
  routeLength: fc.integer({ min: 0, max: 3 }),
});

/** Draws one cached frame and returns the calls it made on the main canvas. */
function cachedFrame(
  canvas: RecordingCanvas,
  cache: StillLayerCache,
  frame: Frame,
): { calls: ReturnType<RecordingCanvas["getCalls"]>; notices: unknown[] } {
  canvas.setPixelRatio(frame.ratio);
  const before = canvas.getCalls().length;
  const notices = drawMapLayersCached(canvas, inputOf(frame), cache, keysOf(frame), true);
  return { calls: canvas.getCalls().slice(before), notices };
}

function builds(canvas: RecordingCanvas): number {
  return canvas.getLayers().reduce((sum, layer) => sum + layer.canvas.clearCount, 0);
}

describe("still-layer cache", () => {
  it("builds each still group once while the camera is still", () => {
    // Feature: map-views, Property 32: Still layers are built once while the Camera is still
    // **Validates: Requirements 30.1, 30.3, 30.4, 30.5**
    fc.assert(
      fc.property(
        frameArb,
        fc.array(fc.tuple(positionArb), { minLength: 2, maxLength: 60 }),
        (base, moves) => {
          const canvas = new RecordingCanvas();
          const cache = new StillLayerCache();
          let layerCalls: number[] = [];
          moves.forEach(([position], index) => {
            const frame = { ...base, position };
            const { calls } = cachedFrame(canvas, cache, frame);
            const layers = [cache.belowLayer, cache.aboveLayer];
            expect(layers.every((l) => l !== undefined)).toBe(true);
            const recorded = layers.map((l) => (l!.canvas as RecordingCanvas).getCalls().length);
            if (index === 0) {
              layerCalls = recorded;
              expect(builds(canvas)).toBe(2);
              expect(recorded[0]).toBeGreaterThan(0);
            } else {
              expect(builds(canvas)).toBe(2);
              expect(recorded).toEqual(layerCalls);
            }
            const blits = calls.filter((c) => c.op === "drawImage");
            expect(blits).toHaveLength(2);
            expect(blits[0]!.args[0]).toBe(cache.belowLayer!.image);
            expect(blits[1]!.args[0]).toBe(cache.aboveLayer!.image);
            const live = new RecordingCanvas();
            const input = inputOf(frame);
            drawRouteOverlay(live, input);
            drawPlayerLayer(live, input);
            expect(calls.filter((c) => c.op !== "drawImage")).toEqual(live.getCalls());
          });
          expect(canvas.getLayers()).toHaveLength(2);
        },
      ),
      { numRuns: 100 },
    );
  });

  const changes: { name: string; both: boolean; change: (f: Frame) => Frame }[] = [
    { name: "mapVersion", both: true, change: (f) => ({ ...f, mapIndex: 1 - f.mapIndex }) },
    { name: "styleVersion", both: true, change: (f) => ({ ...f, styleIndex: 1 - f.styleIndex }) },
    { name: "centerX", both: true, change: (f) => ({ ...f, camera: { ...f.camera, centerX: f.camera.centerX + 1 } }) },
    { name: "centerY", both: true, change: (f) => ({ ...f, camera: { ...f.camera, centerY: f.camera.centerY + 1 } }) },
    { name: "zoom", both: true, change: (f) => ({ ...f, camera: { ...f.camera, zoom: f.camera.zoom * 2 } }) },
    { name: "rotation", both: true, change: (f) => ({ ...f, camera: { ...f.camera, rotationDegrees: f.camera.rotationDegrees + 15 } }) },
    { name: "viewportWidth", both: true, change: (f) => ({ ...f, camera: { ...f.camera, viewportWidth: f.camera.viewportWidth + 10 } }) },
    { name: "viewportHeight", both: true, change: (f) => ({ ...f, camera: { ...f.camera, viewportHeight: f.camera.viewportHeight + 10 } }) },
    { name: "pixelRatio", both: true, change: (f) => ({ ...f, ratio: f.ratio === 1 ? 2 : 1 }) },
    { name: "imagesSignature", both: true, change: (f) => ({ ...f, signature: f.signature + "x" }) },
    { name: "destinationPlace", both: false, change: (f) => ({ ...f, destinationPlaceId: f.destinationPlaceId === "p1" ? "p2" : "p1" }) },
  ];

  it("rebuilds exactly the groups whose key holds the changed input", () => {
    // Feature: map-views, Property 33: A change of one key input rebuilds exactly the groups whose key holds it
    // **Validates: Requirements 30.2, 30.3**
    fc.assert(
      fc.property(
        frameArb,
        fc.constantFrom(...changes),
        fc.tuple(positionArb, positionArb),
        (base0, change, [p2, p3]) => {
          const base: Frame = { ...base0, destinationPlaceId: "p1" };
          const canvas = new RecordingCanvas();
          const cache = new StillLayerCache();
          cachedFrame(canvas, cache, base);
          const belowBefore = cache.belowLayer!;
          const aboveBefore = cache.aboveLayer!;
          const belowBuilds = (belowBefore.canvas as RecordingCanvas).clearCount;
          const aboveBuilds = (aboveBefore.canvas as RecordingCanvas).clearCount;
          expect([belowBuilds, aboveBuilds]).toEqual([1, 1]);

          const changed = { ...change.change(base), position: p2 };
          const second = cachedFrame(canvas, cache, changed);
          const total = builds(canvas);
          if (change.both) {
            // Both groups were drawn again, each once, in this frame.
            expect(total - 2).toBe(2);
          } else {
            expect(cache.belowLayer).toBe(belowBefore);
            expect((cache.belowLayer!.canvas as RecordingCanvas).clearCount).toBe(1);
            expect(cache.aboveLayer).toBe(aboveBefore);
            expect((cache.aboveLayer!.canvas as RecordingCanvas).clearCount).toBe(2);
            expect(total).toBe(3);
          }
          expect(second.calls.filter((c) => c.op === "drawImage")).toHaveLength(2);

          const afterSecond = builds(canvas);
          const third = cachedFrame(canvas, cache, { ...changed, position: p3 });
          expect(builds(canvas)).toBe(afterSecond);
          expect(third.calls.filter((c) => c.op === "drawImage")).toHaveLength(2);
        },
      ),
      { numRuns: 100 },
    );
  });

  it("draws a frame from the cache as it draws it directly", () => {
    // Feature: map-views, Property 34: A frame drawn from the cache equals the frame drawn directly
    // **Validates: Requirements 30.8, 30.10**
    fc.assert(
      fc.property(
        frameArb,
        fc.array(
          fc.record({
            next: frameArb,
            // Which parts of the previous frame the next frame keeps.
            keepMap: fc.boolean(),
            keepStyle: fc.boolean(),
            keepCamera: fc.boolean(),
            keepRatio: fc.boolean(),
            keepSignature: fc.boolean(),
            keepDestination: fc.boolean(),
          }),
          // Up to 6 steps per case: long enough for every keep and change mix, and half the work of 12.
          { minLength: 1, maxLength: 6 },
        ),
        (first, steps) => {
          const canvas = new RecordingCanvas();
          const cache = new StillLayerCache();
          let previous = first;
          const frames: Frame[] = [first];
          for (const s of steps) {
            previous = {
              ...s.next,
              mapIndex: s.keepMap ? previous.mapIndex : s.next.mapIndex,
              styleIndex: s.keepStyle ? previous.styleIndex : s.next.styleIndex,
              camera: s.keepCamera ? previous.camera : s.next.camera,
              ratio: s.keepRatio ? previous.ratio : s.next.ratio,
              signature: s.keepSignature ? previous.signature : s.next.signature,
              destinationPlaceId: s.keepDestination
                ? previous.destinationPlaceId
                : s.next.destinationPlaceId,
            };
            frames.push(previous);
          }
          for (const frame of frames) {
            const cached = cachedFrame(canvas, cache, frame);
            const direct = new RecordingCanvas();
            const directNotices = drawMapLayers(direct, inputOf(frame));
            // Operation, arguments and recorded transform (Requirement 30.8).
            const shape = (calls: readonly RecordedCall[]): unknown[] =>
              calls.map((c) => ({ op: c.op, args: c.args, transform: c.state.transform }));
            expect(shape(expandLayers(cached.calls))).toEqual(shape(direct.getCalls()));
            expect(cached.notices).toEqual(directNotices);
          }
        },
      ),
      { numRuns: 100 },
    );
  });

  it("draws directly and makes no layer call when useCache is false", () => {
    const frame: Frame = { ...fc.sample(frameArb, 1)[0]!, destinationPlaceId: "p1" };
    const canvas = new RecordingCanvas();
    const cache = new StillLayerCache();
    const notices = drawMapLayersCached(canvas, inputOf(frame), cache, keysOf(frame), false);
    const direct = new RecordingCanvas();
    expect(notices).toEqual(drawMapLayers(direct, inputOf(frame)));
    expect(canvas.getCalls()).toEqual(direct.getCalls());
    expect(canvas.getLayers()).toHaveLength(0);
    expect(cache.belowLayer).toBeUndefined();
  });

  it("draws directly with one notice when a layer is refused, and retries after a key change", () => {
    const frame: Frame = { ...fc.sample(frameArb, 1)[0]!, destinationPlaceId: "p1", ratio: 1 };
    const canvas = new RecordingCanvas();
    canvas.failLayers(true);
    const cache = new StillLayerCache();
    const first = cachedFrame(canvas, cache, frame);
    const direct = new RecordingCanvas();
    const directNotices = drawMapLayers(direct, inputOf(frame));
    expect(first.calls).toEqual(direct.getCalls());
    expect(first.notices).toHaveLength(directNotices.length + 1);
    const off = (first.notices as { message: string }[]).filter((n) =>
      n.message.startsWith("The still-layer cache is off, so the map is drawn directly:"),
    );
    expect(off).toHaveLength(1);

    const second = cachedFrame(canvas, cache, { ...frame, position: { x: 1, y: 2, headingDegrees: 3 } });
    expect(second.notices).toHaveLength(directNotices.length);

    const moved = { ...frame, camera: { ...frame.camera, zoom: frame.camera.zoom * 2 } };
    const third = cachedFrame(canvas, cache, moved);
    expect((third.notices as { message: string }[]).some((n) => n.message.includes("cache is off"))).toBe(true);

    canvas.failLayers(false);
    const fourth = cachedFrame(canvas, cache, { ...moved, camera: { ...moved.camera, centerX: moved.camera.centerX + 1 } });
    expect(fourth.calls.filter((c) => c.op === "drawImage")).toHaveLength(2);
    expect(canvas.getLayers()).toHaveLength(2);
  });

  it("repeats the stored notices on a frame drawn from the layers", () => {
    const frame: Frame = { ...fc.sample(frameArb, 1)[0]!, ratio: 1 };
    const input = inputOf(frame);
    input.map.roads[0]!.width = 0;
    const canvas = new RecordingCanvas();
    const cache = new StillLayerCache();
    const keys = keysOf(frame);
    const built = drawMapLayersCached(canvas, input, cache, keys, true);
    const hit = drawMapLayersCached(canvas, input, cache, keys, true);
    expect(built.length).toBeGreaterThan(0);
    expect(hit).toEqual(built);
    expect(canvas.getLayers()[0]!.canvas.clearCount).toBe(1);
  });

  it("blits at (0, 0) at the layer size over the ratio, replaces layers on a resize and releases them", () => {
    const frame: Frame = { ...fc.sample(frameArb, 1)[0]!, ratio: 1.5 };
    const canvas = new RecordingCanvas();
    const cache = new StillLayerCache();
    const { calls } = cachedFrame(canvas, cache, frame);
    const blit = calls.find((c) => c.op === "drawImage")!;
    const layer = cache.belowLayer!;
    expect(blit.args.slice(1)).toEqual([0, 0, layer.pixelWidth / 1.5, layer.pixelHeight / 1.5]);
    const old = canvas.getLayers().slice();
    cachedFrame(canvas, cache, { ...frame, camera: { ...frame.camera, viewportWidth: frame.camera.viewportWidth + 20 } });
    expect(old.every((l) => l.released)).toBe(true);
    expect(canvas.getLayers()).toHaveLength(4);
    cache.release();
    expect(canvas.getLayers().every((l) => l.released)).toBe(true);
    expect(cache.belowLayer).toBeUndefined();
  });
});
