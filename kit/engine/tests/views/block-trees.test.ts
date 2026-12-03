// The trees option: props of the kind "tree" or "bush" stand up in the
// graphics card's mesh, with a shadow, and are then not drawn flat as well.

import { describe, expect, it } from "vitest";

import type { EngineMap, PropData } from "../../src/index.js";
import { blockDetailKey, resolveBlockDetail } from "../../src/views/block-drawing.js";
import type { BlockLayerFrame } from "../../src/views/block-layer.js";
import { buildBlockMesh, TREE_HEIGHT_SHARE, TREE_KINDS } from "../../src/views/block-mesh.js";
import { RecordingCanvas } from "../../src/views/recording-canvas.js";
import { DEFAULT_STYLE } from "../../src/views/style.js";
import { TiltedView } from "../../src/views/tilted-view.js";
import { isViewError } from "../../src/views/view-errors.js";
import { smallTown } from "./helpers/small-town.js";

const tree: PropData = { id: "oak", kind: "tree", x: 10, y: 20, width: 10, height: 10, rotationDegrees: 0 };

function heights(mesh: ReturnType<typeof buildBlockMesh>): number[] {
  const out: number[] = [];
  for (let v = 0; v < mesh.vertexCount; v++) out.push(mesh.positions[v * 3 + 2]!);
  return out;
}

describe("the trees option", () => {
  it("is off by default and goes into the cache key when on", () => {
    expect(resolveBlockDetail(undefined).trees).toBeUndefined();
    expect(resolveBlockDetail({ trees: true }).trees).toBe(true);
    expect(blockDetailKey(resolveBlockDetail({ trees: true }))).toBe("w0r0s0t1");
    expect(TREE_KINDS).toEqual(["tree", "bush"]);
  });

  it("stands a tree up: a trunk from the ground and a crown about one and a third times its width high", () => {
    const mesh = buildBlockMesh([], DEFAULT_STYLE, resolveBlockDetail({ trees: true }), { trees: [tree] });
    expect(mesh.vertexCount).toBeGreaterThan(100);
    expect(mesh.vertexCount % 3).toBe(0);
    const h = heights(mesh);
    expect(Math.min(...h)).toBe(0);
    const top = Math.max(...h);
    expect(top).toBeGreaterThanOrEqual(10 * TREE_HEIGHT_SHARE * 0.9 - 1e-6);
    expect(top).toBeLessThanOrEqual(10 * TREE_HEIGHT_SHARE * 1.1 + 1e-6);
    // Every point within the crown's reach of the trunk.
    for (let v = 0; v < mesh.vertexCount; v++) {
      expect(Math.hypot(mesh.positions[v * 3]! - 10, mesh.positions[v * 3 + 1]! - 20)).toBeLessThanOrEqual(5 + 1e-4);
    }
    // Mostly green.
    for (let v = 0; v < mesh.vertexCount; v++) {
      if (mesh.positions[v * 3 + 2]! < top * 0.5) continue;
      expect(mesh.colors[v * 4 + 1]!).toBeGreaterThan(mesh.colors[v * 4]!);
    }
  });

  it("gives a bush no trunk and half the height, and leaves out other kinds and the trees when off", () => {
    const bushMesh = buildBlockMesh([], DEFAULT_STYLE, resolveBlockDetail({ trees: true }), { trees: [{ ...tree, kind: "bush" }] });
    const treeMesh = buildBlockMesh([], DEFAULT_STYLE, resolveBlockDetail({ trees: true }), { trees: [tree] });
    expect(bushMesh.vertexCount).toBe(treeMesh.vertexCount - 24);
    expect(Math.max(...heights(bushMesh))).toBeLessThan(Math.max(...heights(treeMesh)) * 0.6);
    expect(buildBlockMesh([], DEFAULT_STYLE, resolveBlockDetail({ trees: true }), { trees: [{ ...tree, kind: "marker" }] }).vertexCount).toBe(0);
    expect(buildBlockMesh([], DEFAULT_STYLE, resolveBlockDetail(undefined), { trees: [tree] }).vertexCount).toBe(0);
    expect(buildBlockMesh([], DEFAULT_STYLE, resolveBlockDetail({ trees: true }), { trees: [{ ...tree, width: 0 }] }).vertexCount).toBe(0);
  });

  it("casts a round shadow on the ground towards the south-east when shadows are on", () => {
    const off = buildBlockMesh([], DEFAULT_STYLE, resolveBlockDetail({ trees: true }), { trees: [tree] });
    const on = buildBlockMesh([], DEFAULT_STYLE, resolveBlockDetail({ trees: true, shadow: true }), { trees: [tree] });
    expect(off.shadowVertexCount).toBe(0);
    expect(on.shadowVertexCount).toBeGreaterThan(0);
    let sx = 0;
    let sy = 0;
    for (let v = 0; v < on.shadowVertexCount; v++) {
      expect(on.shadowPositions[v * 3 + 2]).toBe(0);
      sx += on.shadowPositions[v * 3]!;
      sy += on.shadowPositions[v * 3 + 1]!;
    }
    expect(sx / on.shadowVertexCount).toBeGreaterThan(10);
    expect(sy / on.shadowVertexCount).toBeGreaterThan(20);
  });

  it("is the same tree every time for the same id", () => {
    const a = buildBlockMesh([], DEFAULT_STYLE, resolveBlockDetail({ trees: true }), { trees: [tree] });
    const b = buildBlockMesh([], DEFAULT_STYLE, resolveBlockDetail({ trees: true }), { trees: [tree] });
    expect([...a.positions]).toEqual([...b.positions]);
    expect([...a.colors]).toEqual([...b.colors]);
  });
});

describe("a tilted view with standing trees", () => {
  function town(): EngineMap {
    const map = smallTown();
    map.props.push({ ...tree, x: 20, y: 30 });
    return map;
  }
  const state = { position: { x: 10, y: 0, headingDegrees: 0 } };
  const make = (trees: boolean): TiltedView => {
    const made = TiltedView.create(town(), { width: 300, height: 300, blockDetail: { trees } });
    if (isViewError(made)) throw new Error(made.message);
    return made;
  };
  const fills = (v: TiltedView): number => {
    const canvas = new RecordingCanvas();
    v.draw(canvas, state, 0);
    return canvas.findCalls("fill").length;
  };

  it("hands the trees to the block layer and does not draw them flat as well", () => {
    const frames: BlockLayerFrame[] = [];
    const layered = make(true);
    layered.setBlockLayer({ paint: (f) => (frames.push(f), { the: "picture" }), destroy: () => undefined });
    const flatFills = fills(layered);
    expect(frames[0]!.mesh().vertexCount).toBeGreaterThan(0);
    // With the option off the same layer gets no tree, and the flat circle is drawn.
    const plain = make(false);
    plain.setBlockLayer({ paint: () => ({ the: "picture" }), destroy: () => undefined });
    expect(fills(plain)).toBeGreaterThan(flatFills);
  });

  it("draws the trees flat as before where there is no block layer", () => {
    expect(fills(make(true))).toBe(fills(make(false)));
  });
});
