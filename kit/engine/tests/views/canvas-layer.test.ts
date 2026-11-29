import { describe, expect, it } from "vitest";
import { CanvasAdapter, type CanvasLike } from "../../src/views/canvas-adapter";
import type { CanvasLayer } from "../../src/views/canvas-interface";
import { SafeCanvas } from "../../src/views/draw-safe";
import { RecordingCanvas } from "../../src/views/recording-canvas";
import { isViewError, type ViewError } from "../../src/views/view-errors";
import { FakeContext, FakeLayerFactory } from "./helpers/stand-ins";

function layerOf(result: CanvasLayer | ViewError): CanvasLayer {
  if (isViewError(result)) throw new Error(result.message);
  return result;
}

describe("RecordingCanvas layers", () => {
  it("keeps the layer calls apart from its own calls", () => {
    const canvas = new RecordingCanvas();
    const layer = layerOf(canvas.createLayer(100, 50));
    layer.canvas.beginPath();
    layer.canvas.fill();
    expect(canvas.getCalls()).toHaveLength(0);
    expect((layer.canvas as RecordingCanvas).getCalls().map((c) => c.op)).toEqual(["beginPath", "fill"]);
  });

  it("lists the layers in order of creation, with the pixel size", () => {
    const canvas = new RecordingCanvas();
    canvas.setPixelRatio(1.5);
    const a = layerOf(canvas.createLayer(100, 50));
    const b = layerOf(canvas.createLayer(10, 10));
    expect(canvas.getLayers()).toEqual([a, b]);
    expect([a.pixelWidth, a.pixelHeight, a.pixelRatio]).toEqual([150, 75, 1.5]);
  });

  it("clear() empties the layer calls and raises clearCount; release() is recorded", () => {
    const canvas = new RecordingCanvas();
    const layer = layerOf(canvas.createLayer(10, 10));
    const surface = layer.canvas as RecordingCanvas;
    surface.beginPath();
    layer.clear();
    expect(surface.getCalls()).toHaveLength(0);
    expect(surface.clearCount).toBe(1);
    layer.clear();
    expect(surface.clearCount).toBe(2);
    layer.release();
    expect(canvas.getLayers()[0]!.released).toBe(true);
  });

  it("getPixelRatio follows setPixelRatio (default 1)", () => {
    const canvas = new RecordingCanvas();
    expect(canvas.getPixelRatio()).toBe(1);
    canvas.setPixelRatio(2);
    expect(canvas.getPixelRatio()).toBe(2);
  });

  it("failLayers(true) gives a ViewError and makes no layer", () => {
    const canvas = new RecordingCanvas();
    canvas.failLayers(true);
    const result = canvas.createLayer(10, 10);
    expect(isViewError(result)).toBe(true);
    expect(canvas.getLayers()).toHaveLength(0);
    canvas.failLayers(false);
    expect(isViewError(canvas.createLayer(10, 10))).toBe(false);
  });
});

function adapterWith(
  factory?: (w: number, h: number) => CanvasLike | undefined,
  ctx = new FakeContext(),
): CanvasAdapter {
  const canvas: CanvasLike = { width: 300, height: 150, getContext: () => ctx };
  const adapter = CanvasAdapter.mount(canvas, factory ? { createOffscreen: factory } : undefined);
  if (isViewError(adapter)) throw new Error(adapter.message);
  return adapter;
}

describe("CanvasAdapter layers", () => {
  it.each([
    [1, 200, 100, 200, 100],
    [2, 200, 100, 400, 200],
    [1.5, 201, 101, 302, 152],
  ])("makes a layer of the canvas pixel size at ratio %s", (ratio, cssW, cssH, pw, ph) => {
    const factory = new FakeLayerFactory();
    const adapter = adapterWith(factory.create);
    adapter.resize(cssW, cssH, ratio);
    expect(adapter.getPixelRatio()).toBe(ratio);
    const layer = layerOf(adapter.createLayer(cssW, cssH));
    expect([layer.pixelWidth, layer.pixelHeight, layer.pixelRatio]).toEqual([pw, ph, ratio]);
    const offscreen = factory.made[0]!;
    expect([offscreen.width, offscreen.height]).toEqual([pw, ph]);
    expect(layer.image).toBe(offscreen);
  });

  it("uses the clamped ratio, not the asked one", () => {
    const factory = new FakeLayerFactory();
    const adapter = adapterWith(factory.create);
    adapter.resize(100, 100, 5);
    expect(adapter.getPixelRatio()).toBe(3);
    const layer = layerOf(adapter.createLayer(100, 100));
    expect([layer.pixelWidth, layer.pixelRatio]).toEqual([300, 3]);
  });

  it("sets the identity transform and scales once by the ratio", () => {
    const log: unknown[][] = [];
    const ctx = new FakeContext();
    ctx.setTransform = ((...a: unknown[]) => log.push(["setTransform", ...a])) as never;
    ctx.scale = ((...a: unknown[]) => log.push(["scale", ...a])) as never;
    const adapter = adapterWith((w, h) => ({ width: w, height: h, getContext: () => ctx }));
    adapter.resize(100, 50, 2);
    log.length = 0;
    layerOf(adapter.createLayer(100, 50));
    expect(log).toEqual([["setTransform", 1, 0, 0, 1, 0, 0], ["scale", 2, 2]]);
  });

  it("clear() clears the whole layer under the identity transform and restores", () => {
    const log: unknown[][] = [];
    const ctx = new FakeContext();
    ctx.save = () => log.push(["save"]);
    ctx.restore = () => log.push(["restore"]);
    ctx.setTransform = ((...a: unknown[]) => log.push(["setTransform", ...a])) as never;
    ctx.clearRect = ((...a: unknown[]) => log.push(["clearRect", ...a])) as never;
    const adapter = adapterWith((w, h) => ({ width: w, height: h, getContext: () => ctx }));
    adapter.resize(100, 50, 2);
    const layer = layerOf(adapter.createLayer(100, 50));
    log.length = 0;
    layer.clear();
    expect(log).toEqual([["save"], ["setTransform", 1, 0, 0, 1, 0, 0], ["clearRect", 0, 0, 200, 100], ["restore"]]);
  });

  it("release() sets the offscreen size to 0", () => {
    const factory = new FakeLayerFactory();
    const adapter = adapterWith(factory.create);
    adapter.resize(100, 50, 1);
    const layer = layerOf(adapter.createLayer(100, 50));
    expect(factory.made[0]!.released).toBe(false);
    layer.release();
    expect(factory.made[0]!.released).toBe(true);
  });

  const cases: Array<[string, () => CanvasLayer | ViewError]> = [
    ["a missing factory", () => {
      const adapter = adapterWith();
      adapter.resize(100, 100, 1);
      return adapter.createLayer(100, 100);
    }],
    ["a factory that returns nothing", () => {
      const adapter = adapterWith(() => undefined);
      adapter.resize(100, 100, 1);
      return adapter.createLayer(100, 100);
    }],
    ["an offscreen canvas without a context", () => {
      const adapter = adapterWith((w, h) => ({ width: w, height: h, getContext: () => null }));
      adapter.resize(100, 100, 1);
      return adapter.createLayer(100, 100);
    }],
    ["a size of 0", () => {
      const adapter = adapterWith(new FakeLayerFactory().create);
      adapter.resize(100, 100, 1);
      return adapter.createLayer(0, 100);
    }],
    ["an area above 16,777,216 pixels", () => {
      const adapter = adapterWith(new FakeLayerFactory().create);
      adapter.resize(100, 100, 1);
      return adapter.createLayer(4097, 4096);
    }],
  ];
  it.each(cases)("gives a plain ViewError for %s", (_name, make) => {
    const result = make();
    expect(isViewError(result)).toBe(true);
    if (isViewError(result)) {
      expect(result.message).toMatch(/^No offscreen layer was made: .+\.$/);
    }
  });

  it("accepts exactly 16,777,216 pixels", () => {
    const adapter = adapterWith(new FakeLayerFactory().create);
    adapter.resize(100, 100, 1);
    expect(isViewError(adapter.createLayer(4096, 4096))).toBe(false);
  });
});

describe("SafeCanvas layers", () => {
  it("passes both operations to the wrapped canvas", () => {
    const inner = new RecordingCanvas();
    inner.setPixelRatio(2);
    const safe = new SafeCanvas(inner);
    expect(safe.getPixelRatio()).toBe(2);
    const layer = layerOf(safe.createLayer(10, 10));
    expect(inner.getLayers()).toEqual([layer]);
    inner.failLayers(true);
    expect(isViewError(safe.createLayer(10, 10))).toBe(true);
  });
});
