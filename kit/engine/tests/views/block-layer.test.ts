// The WebGL block layer, driven with a stand-in context that records its
// calls: when it gives a layer and when not, what one frame sends to the
// card, when the mesh is built again, and how a View uses the layer.

import { describe, expect, it } from "vitest";

import type { EngineMap, Route } from "../../src/types.js";
import { DEFAULT_STYLE } from "../../src/views/style.js";
import {
  createBlockLayer,
  BLOCK_LAYER_MAX_SIDE,
  type BlockLayer,
  type BlockLayerFrame,
  type BlockLayerPart,
} from "../../src/views/block-layer.js";
import type { BlockMesh } from "../../src/views/block-mesh.js";
import { RecordingCanvas } from "../../src/views/recording-canvas.js";
import { FullMap } from "../../src/views/full-map.js";
import { mountFullMap, mountTiltedView } from "../../src/views/mount.js";
import { TiltedView } from "../../src/views/tilted-view.js";
import { isViewError } from "../../src/views/view-errors.js";
import { smallTown } from "./helpers/small-town.js";

interface Fake {
  canvas: { width: number; height: number; getContext(id: string, attributes?: Record<string, unknown>): unknown; addEventListener(type: string, listener: (e: { preventDefault(): void }) => void): void };
  calls: [string, ...unknown[]][];
  attributes: Record<string, unknown> | undefined;
  fire(type: string): void;
  lost: boolean;
}

/** A canvas whose "webgl" context records every call. `renderer` is the name the card reports. */
function fake(renderer = "ANGLE (Some Card Direct3D11)", options: { compileOk?: boolean } = {}): Fake {
  const calls: [string, ...unknown[]][] = [];
  const listeners = new Map<string, (e: { preventDefault(): void }) => void>();
  const state: Fake = {
    calls,
    attributes: undefined,
    lost: false,
    fire: (type) => listeners.get(type)?.({ preventDefault: () => undefined }),
    canvas: {
      width: 1,
      height: 1,
      addEventListener: (type, listener) => void listeners.set(type, listener),
      getContext: (id, attributes) => {
        if (id !== "webgl") return null;
        state.attributes = attributes;
        return gl;
      },
    },
  };
  const constants = {
    VERTEX_SHADER: 1, FRAGMENT_SHADER: 2, COMPILE_STATUS: 3, LINK_STATUS: 4, ARRAY_BUFFER: 5, STATIC_DRAW: 6,
    COLOR_BUFFER_BIT: 16384, DEPTH_BUFFER_BIT: 256, DEPTH_TEST: 7, LEQUAL: 8, BLEND: 9, CULL_FACE: 10,
    FLOAT: 11, UNSIGNED_BYTE: 12, TRIANGLES: 13, RENDERER: 14, STENCIL_BUFFER_BIT: 1024, STENCIL_TEST: 15,
    NOTEQUAL: 16, KEEP: 17, REPLACE: 18, ONE: 19, ONE_MINUS_SRC_ALPHA: 20,
  };
  const gl: Record<string, unknown> = new Proxy(constants as Record<string, unknown>, {
    get(target, name: string) {
      if (name in target) return target[name];
      return (...args: unknown[]): unknown => {
        calls.push([name, ...args]);
        switch (name) {
          case "getExtension": return args[0] === "WEBGL_debug_renderer_info" ? { UNMASKED_RENDERER_WEBGL: 99 } : null;
          case "getParameter": return renderer;
          case "createShader": case "createProgram": case "createBuffer": return {};
          case "getShaderParameter": return options.compileOk !== false;
          case "getProgramParameter": return true;
          case "getAttribLocation": return args[1] === "aPosition" ? 0 : 1;
          case "getUniformLocation": return {};
          case "isContextLost": return state.lost;
          default: return undefined;
        }
      };
    },
  });
  return state;
}

const NO_SHADOWS = { shadowPositions: new Float32Array(0), shadowVertexCount: 0, shadowColor: [0, 0, 0, 0] as const };
const mesh: BlockMesh = { positions: new Float32Array(18), colors: new Uint8Array(24), vertexCount: 6, ...NO_SHADOWS };
const owner = {};
const frame = (over: Partial<BlockLayerFrame> = {}): BlockLayerFrame => ({
  mesh: () => mesh,
  meshOwner: owner,
  meshKey: "1",
  matrix: new Float32Array(16),
  cssWidth: 400,
  cssHeight: 300,
  pixelRatio: 2,
  ...over,
});
const names = (f: Fake): string[] => f.calls.map((c) => c[0]);

describe("createBlockLayer", () => {
  it("gives no layer without a canvas maker, a canvas, a context, or when the shaders do not compile", () => {
    expect(createBlockLayer(undefined)).toBeUndefined();
    expect(createBlockLayer(() => undefined)).toBeUndefined();
    expect(createBlockLayer(() => ({ width: 1, height: 1, getContext: () => null }))).toBeUndefined();
    expect(createBlockLayer(() => { throw new Error("no canvas"); })).toBeUndefined();
    expect(createBlockLayer(() => fake("ANGLE (Some Card)", { compileOk: false }).canvas)).toBeUndefined();
  });

  it("asks for a context that fails where it would be slow, and refuses one drawn by the processor", () => {
    const real = fake();
    expect(createBlockLayer(() => real.canvas)).toBeDefined();
    expect(real.attributes).toMatchObject({ failIfMajorPerformanceCaveat: true, depth: true, premultipliedAlpha: true });
    for (const name of ["Google SwiftShader", "llvmpipe (LLVM 15)", "Microsoft Basic Render Driver", "ANGLE (Software Adapter)"]) {
      expect(createBlockLayer(() => fake(name).canvas), name).toBeUndefined();
    }
  });
});

describe("a block layer's frame", () => {
  const made = (): { f: Fake; layer: BlockLayer } => {
    const f = fake();
    const layer = createBlockLayer(() => f.canvas);
    if (layer === undefined) throw new Error("no layer");
    f.calls.length = 0;
    return { f, layer };
  };

  it("sizes the canvas in device pixels, clears, and draws the mesh in one call with the depth test on", () => {
    const { f, layer } = made();
    const m = new Float32Array(16).fill(0.5);
    expect(layer.paint(frame({ matrix: m }))).toBe(f.canvas);
    expect([f.canvas.width, f.canvas.height]).toEqual([800, 600]);
    expect(f.calls.find((c) => c[0] === "viewport")).toEqual(["viewport", 0, 0, 800, 600]);
    expect(f.calls.find((c) => c[0] === "clearColor")).toEqual(["clearColor", 0, 0, 0, 0]);
    expect(f.calls.filter((c) => c[0] === "enable").map((c) => c[1])).toEqual([7]);
    expect(f.calls.find((c) => c[0] === "uniformMatrix4fv")![3]).toBe(m);
    expect(f.calls.filter((c) => c[0] === "drawArrays")).toEqual([["drawArrays", 13, 0, 6]]);
    // Clear before draw.
    expect(names(f).indexOf("clear")).toBeLessThan(names(f).indexOf("drawArrays"));
  });

  it("sends the mesh once, and again only for a new owner or key", () => {
    const { f, layer } = made();
    let built = 0;
    const counted = (): BlockMesh => {
      built += 1;
      return mesh;
    };
    layer.paint(frame({ mesh: counted }));
    layer.paint(frame({ mesh: counted }));
    expect(built).toBe(1);
    // Positions, colours and shadows: three buffers.
    expect(names(f).filter((n) => n === "bufferData")).toHaveLength(3);
    layer.paint(frame({ mesh: counted, meshKey: "2" }));
    expect(built).toBe(2);
    layer.paint(frame({ mesh: counted, meshKey: "2", meshOwner: {} }));
    expect(built).toBe(3);
    expect(names(f).filter((n) => n === "drawArrays")).toHaveLength(4);
  });

  it("draws the shadows first, each pixel darkened once, then the blocks with the depth test", () => {
    const { f, layer } = made();
    const shadowed: BlockMesh = {
      ...mesh,
      shadowPositions: new Float32Array(27),
      shadowVertexCount: 9,
      shadowColor: [51, 102, 153, 128],
    };
    layer.paint(frame({ mesh: () => shadowed }));
    const draws = f.calls.filter((c) => c[0] === "drawArrays");
    expect(draws).toEqual([["drawArrays", 13, 0, 9], ["drawArrays", 13, 0, 6]]);
    const order = names(f);
    const firstDraw = order.indexOf("drawArrays");
    // Before the shadows: the stencil test that lets a pixel through once, and blending.
    expect(f.calls.find((c) => c[0] === "stencilFunc")).toEqual(["stencilFunc", 16, 1, 0xff]);
    expect(f.calls.find((c) => c[0] === "stencilOp")).toEqual(["stencilOp", 17, 17, 18]);
    expect(order.indexOf("stencilFunc")).toBeLessThan(firstDraw);
    expect(f.calls.find((c) => c[0] === "blendFunc")).toEqual(["blendFunc", 19, 20]);
    // One colour for every shadow.
    const colour = f.calls.find((c) => c[0] === "vertexAttrib4f")!;
    expect(colour.slice(2).map((v) => Math.round((v as number) * 255))).toEqual([51, 102, 153, 128]);
    // After them the stencil test is off again and the depth test on for the blocks.
    const between = f.calls.slice(firstDraw + 1, order.lastIndexOf("drawArrays"));
    expect(between).toContainEqual(["disable", 15]);
    expect(between).toContainEqual(["enable", 7]);
    expect(f.attributes).toMatchObject({ stencil: true });
  });

  it("draws only the shadows, or only the blocks, when asked for one part", () => {
    const shadowed: BlockMesh = {
      ...mesh,
      shadowPositions: new Float32Array(27),
      shadowVertexCount: 9,
      shadowColor: [51, 102, 153, 128],
    };
    const { f, layer } = made();
    expect(layer.paint(frame({ mesh: () => shadowed }), "shadows")).toBe(f.canvas);
    expect(f.calls.filter((c) => c[0] === "drawArrays")).toEqual([["drawArrays", 13, 0, 9]]);
    f.calls.length = 0;
    expect(layer.paint(frame({ mesh: () => shadowed }), "blocks")).toBe(f.canvas);
    // Each picture starts clear: the shadows of the first are gone.
    expect(names(f)).toContain("clear");
    expect(f.calls.filter((c) => c[0] === "drawArrays")).toEqual([["drawArrays", 13, 0, 6]]);
    f.calls.length = 0;
    layer.paint(frame({ mesh: () => shadowed }), "all");
    expect(f.calls.filter((c) => c[0] === "drawArrays")).toEqual([["drawArrays", 13, 0, 9], ["drawArrays", 13, 0, 6]]);
  });

  it("clears and draws nothing for an empty mesh, and keeps a large view inside the size limit", () => {
    const { f, layer } = made();
    const empty: BlockMesh = { positions: new Float32Array(0), colors: new Uint8Array(0), vertexCount: 0, ...NO_SHADOWS };
    expect(layer.paint(frame({ mesh: () => empty }))).toBe(f.canvas);
    expect(names(f)).toContain("clear");
    expect(names(f)).not.toContain("drawArrays");
    layer.paint(frame({ cssWidth: 3000, cssHeight: 1500, pixelRatio: 3 }));
    expect(f.canvas.width).toBe(BLOCK_LAYER_MAX_SIDE);
    expect(f.canvas.height).toBe(BLOCK_LAYER_MAX_SIDE / 2);
  });

  it("returns nothing while the context is lost, sets itself up again when it is given back, and nothing after destroy", () => {
    const { f, layer } = made();
    expect(layer.paint(frame())).toBe(f.canvas);
    f.fire("webglcontextlost");
    expect(layer.paint(frame())).toBeUndefined();
    f.calls.length = 0;
    f.fire("webglcontextrestored");
    expect(names(f)).toContain("linkProgram");
    let built = 0;
    expect(layer.paint(frame({ mesh: () => { built += 1; return mesh; } }))).toBe(f.canvas);
    // The buffers of the old context are gone: the mesh is sent again.
    expect(built).toBe(1);
    f.lost = true;
    expect(layer.paint(frame())).toBeUndefined();
    f.lost = false;
    layer.destroy();
    expect(names(f)).toContain("deleteProgram");
    expect(layer.paint(frame())).toBeUndefined();
    layer.destroy();
  });
});

describe("a tilted view with a block layer", () => {
  function town(): EngineMap {
    const map = smallTown();
    map.props.push(
      { id: "b1", kind: "building", x: 20, y: 60, width: 14, height: 10, rotationDegrees: 0 },
      { id: "b2", kind: "tower", x: 82, y: 82, width: 8, height: 8, rotationDegrees: 0 },
    );
    return map;
  }
  const state = { position: { x: 10, y: 0, headingDegrees: 0 } };
  const view = (): TiltedView => {
    const made = TiltedView.create(town(), { width: 300, height: 300 });
    if (isViewError(made)) throw new Error(made.message);
    return made;
  };
  const picture = { the: "picture" };

  it("draws the layer's picture over the whole view instead of the 2D blocks, with every block of the map in the mesh", () => {
    const plain = new RecordingCanvas();
    view().draw(plain, state, 0);
    const frames: BlockLayerFrame[] = [];
    const layered = view();
    layered.setBlockLayer({ paint: (f) => (frames.push(f), picture), destroy: () => undefined });
    const canvas = new RecordingCanvas();
    layered.draw(canvas, state, 0);
    expect(frames).toHaveLength(1);
    expect(frames[0]!.cssWidth).toBe(300);
    expect(frames[0]!.matrix).toHaveLength(16);
    // Two boxes: ten triangles each.
    expect(frames[0]!.mesh().vertexCount).toBe(60);
    const images = canvas.findCalls("drawImage").filter((c) => c.args[0] === picture);
    expect(images.map((c) => c.args.slice(1))).toEqual([[0, 0, 300, 300]]);
    // The walls and roofs are not filled in 2D any more.
    expect(canvas.findCalls("fill").length).toBeLessThan(plain.findCalls("fill").length);
  });

  it("draws the blocks in 2D when the layer cannot draw, exactly as without a layer", () => {
    const calls = (v: TiltedView): string => {
      const canvas = new RecordingCanvas();
      v.draw(canvas, state, 0);
      return JSON.stringify(canvas.getCalls().map((c) => [c.op, c.args.length]));
    };
    const failing = view();
    failing.setBlockLayer({ paint: () => undefined, destroy: () => undefined });
    expect(calls(failing)).toBe(calls(view()));
  });

  it("with shadows on, puts the shadows under the route line and the blocks over it", () => {
    const route: Route = {
      parts: [{ roadId: "r1", direction: "forward", start: { x: 0, y: 0 }, end: { x: 100, y: 0 } }],
      lengthWorldUnits: 100,
      destination: { placeId: "p1" },
    };
    const shadowPicture = { the: "shadows" };
    const blockPicture = { the: "blocks" };
    const parts: (BlockLayerPart | undefined)[] = [];
    const v = TiltedView.create(town(), { width: 300, height: 300, blockDetail: { shadow: true } });
    if (isViewError(v)) throw new Error(v.message);
    v.setBlockLayer({
      paint: (_f, part) => (parts.push(part), part === "shadows" ? shadowPicture : blockPicture),
      destroy: () => undefined,
    });
    const canvas = new RecordingCanvas();
    v.draw(canvas, { position: state.position, remainingRoute: route }, 0);
    expect(parts).toEqual(["shadows", "blocks"]);
    const calls = canvas.getCalls();
    const at = (picture: object): number => calls.findIndex((c) => c.op === "drawImage" && c.args[0] === picture);
    const routeColour = calls.findIndex((c) => c.op === "setStrokeColor" && c.args[0] === DEFAULT_STYLE.routeLineColor);
    expect(at(shadowPicture)).toBeGreaterThanOrEqual(0);
    expect(routeColour).toBeGreaterThan(at(shadowPicture));
    expect(at(blockPicture)).toBeGreaterThan(routeColour);
  });

  it("with shadows on, draws shadows and blocks in 2D when the layer cannot draw, exactly as without a layer", () => {
    const calls = (v: TiltedView): string => {
      const canvas = new RecordingCanvas();
      v.draw(canvas, state, 0);
      return JSON.stringify(canvas.getCalls().map((c) => [c.op, c.args.length]));
    };
    const shadowed = (): TiltedView => {
      const made = TiltedView.create(town(), { width: 300, height: 300, blockDetail: { shadow: true } });
      if (isViewError(made)) throw new Error(made.message);
      return made;
    };
    const failing = shadowed();
    failing.setBlockLayer({ paint: () => undefined, destroy: () => undefined });
    expect(calls(failing)).toBe(calls(shadowed()));
  });

  it("asks for a new mesh after the map or a height factor changes", () => {
    const keys: string[] = [];
    const v = view();
    v.setBlockLayer({ paint: (f) => (keys.push(f.meshKey), picture), destroy: () => undefined });
    v.draw(new RecordingCanvas(), state, 0);
    v.setHeightFactor("building", 2);
    v.draw(new RecordingCanvas(), state, 100);
    v.setMap(town());
    v.draw(new RecordingCanvas(), state, 200);
    expect(new Set(keys).size).toBe(3);
  });
});

describe("the renderer option of mountTiltedView", () => {
  it("refuses a value that is neither \"canvas\" nor \"webgl\", naming the option", () => {
    const result = mountTiltedView({} as never, {} as never, { renderer: "fast" } as never);
    expect(isViewError(result)).toBe(true);
    expect((result as { message: string }).message).toContain("renderer");
  });
});

describe("a tilted full map with a block layer", () => {
  function town(): EngineMap {
    const map = smallTown();
    map.props.push(
      { id: "b1", kind: "building", x: 20, y: 60, width: 14, height: 10, rotationDegrees: 0 },
      { id: "b2", kind: "tower", x: 82, y: 82, width: 8, height: 8, rotationDegrees: 0 },
    );
    return map;
  }
  const state = { position: { x: 10, y: 0, headingDegrees: 0 }, remainingRoute: undefined };
  const picture = { the: "picture" };
  const fills = (canvas: RecordingCanvas): number =>
    [canvas, ...canvas.getLayers().map((l) => l.canvas)].reduce((sum, c) => sum + c.findCalls("fill").length, 0);
  const images = (canvas: RecordingCanvas): unknown[][] =>
    [canvas, ...canvas.getLayers().map((l) => l.canvas)].flatMap((c) => c.findCalls("drawImage").filter((call) => call.args[0] === picture).map((call) => call.args.slice(1)));

  it("draws the layer's picture in place of the 2D blocks when tilted, and never asks the layer when flat", () => {
    const frames: BlockLayerFrame[] = [];
    const layer: BlockLayer = { paint: (f) => (frames.push(f), picture), destroy: () => undefined };
    const plain = FullMap.create(town(), { width: 300, height: 300, tilted: true });
    const layered = FullMap.create(town(), { width: 300, height: 300, tilted: true });
    if (isViewError(plain) || isViewError(layered)) throw new Error("no view");
    layered.setBlockLayer(layer);
    const a = new RecordingCanvas();
    const b = new RecordingCanvas();
    plain.draw(a, state, 0);
    layered.draw(b, state, 0);
    expect(frames).toHaveLength(1);
    expect(frames[0]!.mesh().vertexCount).toBe(60);
    expect(images(b)).toEqual([[0, 0, 300, 300]]);
    expect(fills(b)).toBeLessThan(fills(a));
    const flat = FullMap.create(town(), { width: 300, height: 300 });
    if (isViewError(flat)) throw new Error(flat.message);
    flat.setBlockLayer(layer);
    flat.draw(new RecordingCanvas(), state, 0);
    expect(frames).toHaveLength(1);
  });

  it("draws the blocks in 2D when the layer cannot draw", () => {
    const failing = FullMap.create(town(), { width: 300, height: 300, tilted: true });
    const plain = FullMap.create(town(), { width: 300, height: 300, tilted: true });
    if (isViewError(failing) || isViewError(plain)) throw new Error("no view");
    failing.setBlockLayer({ paint: () => undefined, destroy: () => undefined });
    const a = new RecordingCanvas();
    const b = new RecordingCanvas();
    plain.draw(a, state, 0);
    failing.draw(b, state, 0);
    expect(fills(b)).toBe(fills(a));
  });

  it("refuses a renderer of mountFullMap that is neither \"canvas\" nor \"webgl\"", () => {
    const result = mountFullMap({} as never, {} as never, { renderer: "fast" } as never);
    expect(isViewError(result)).toBe(true);
    expect((result as { message: string }).message).toContain("renderer");
  });
});
