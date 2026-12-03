// The hills option: blocked areas of the kind "mountain" stand up in the
// graphics card's mesh as rugged hills on their outlines.

import { describe, expect, it } from "vitest";

import type { EngineMap } from "../../src/index.js";
import { blockDetailKey, resolveBlockDetail } from "../../src/views/block-drawing.js";
import type { BlockLayerFrame } from "../../src/views/block-layer.js";
import { buildBlockMesh, HILL_HEIGHT_SHARE, HILL_KIND, HILL_MAX_HEIGHT } from "../../src/views/block-mesh.js";
import type { Point } from "../../src/views/camera.js";
import { RecordingCanvas } from "../../src/views/recording-canvas.js";
import { DEFAULT_STYLE } from "../../src/views/style.js";
import { TiltedView } from "../../src/views/tilted-view.js";
import { isViewError } from "../../src/views/view-errors.js";
import { smallTown } from "./helpers/small-town.js";

/** An oval of 40 corners about (100, 50), 80 by 40. */
const oval: Point[] = Array.from({ length: 40 }, (_, i) => {
  const a = (i / 40) * 2 * Math.PI;
  return { x: 100 + 80 * Math.cos(a), y: 50 + 40 * Math.sin(a) };
});
const ovalArea = Math.abs(oval.reduce((sum, p, i) => sum + p.x * oval[(i + 1) % oval.length]!.y - oval[(i + 1) % oval.length]!.x * p.y, 0)) / 2;

describe("the hills option", () => {
  it("is off by default and goes into the cache key when on", () => {
    expect(resolveBlockDetail(undefined).hills).toBeUndefined();
    expect(resolveBlockDetail({ hills: true }).hills).toBe(true);
    expect(blockDetailKey(resolveBlockDetail({ hills: true }))).toBe("w0r0s0h1");
    expect(HILL_KIND).toBe("mountain");
  });

  it("raises an outline to a hill: the foot on the outline at the ground, the top over the middle", () => {
    const mesh = buildBlockMesh([], DEFAULT_STYLE, resolveBlockDetail({ hills: true }), { hills: [oval] });
    expect(mesh.vertexCount).toBeGreaterThan(oval.length * 6);
    let top = 0;
    let topAt = { x: 0, y: 0 };
    for (let v = 0; v < mesh.vertexCount; v++) {
      const x = mesh.positions[v * 3]!;
      const y = mesh.positions[v * 3 + 1]!;
      const h = mesh.positions[v * 3 + 2]!;
      expect(h).toBeGreaterThanOrEqual(0);
      if (h > top) {
        top = h;
        topAt = { x, y };
      }
      // At the ground only on the outline itself.
      if (h === 0) expect(oval.some((p) => Math.hypot(p.x - x, p.y - y) < 1e-3)).toBe(true);
    }
    const expected = Math.min(HILL_MAX_HEIGHT, HILL_HEIGHT_SHARE * Math.sqrt(ovalArea));
    // The ridges may lift a slope a little, but the peak is the expected height over the middle.
    expect(top).toBeGreaterThanOrEqual(expected - 1e-3);
    expect(top).toBeLessThan(expected * 1.15);
    expect(Math.hypot(topAt.x - 100, topAt.y - 50)).toBeLessThan(20);
  });

  it("is the same hill every time, leaves out a bad outline, and draws nothing when off", () => {
    const a = buildBlockMesh([], DEFAULT_STYLE, resolveBlockDetail({ hills: true }), { hills: [oval] });
    const b = buildBlockMesh([], DEFAULT_STYLE, resolveBlockDetail({ hills: true }), { hills: [oval] });
    expect([...a.positions]).toEqual([...b.positions]);
    expect([...a.colors]).toEqual([...b.colors]);
    expect(buildBlockMesh([], DEFAULT_STYLE, resolveBlockDetail({ hills: true }), { hills: [oval.slice(0, 2)] }).vertexCount).toBe(0);
    const line = [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 20, y: 0 }];
    expect(buildBlockMesh([], DEFAULT_STYLE, resolveBlockDetail({ hills: true }), { hills: [line] }).vertexCount).toBe(0);
    expect(buildBlockMesh([], DEFAULT_STYLE, resolveBlockDetail(undefined), { hills: [oval] }).vertexCount).toBe(0);
  });

  it("is lighter near the top than at the foot", () => {
    const mesh = buildBlockMesh([], DEFAULT_STYLE, resolveBlockDetail({ hills: true }), { hills: [oval] });
    let footSum = 0;
    let foot = 0;
    let topSum = 0;
    let tops = 0;
    const peak = Math.max(...Array.from({ length: mesh.vertexCount }, (_, v) => mesh.positions[v * 3 + 2]!));
    for (let v = 0; v < mesh.vertexCount; v++) {
      const h = mesh.positions[v * 3 + 2]!;
      const brightness = mesh.colors[v * 4]! + mesh.colors[v * 4 + 1]! + mesh.colors[v * 4 + 2]!;
      if (h === 0) {
        footSum += brightness;
        foot += 1;
      } else if (h > peak * 0.9) {
        topSum += brightness;
        tops += 1;
      }
    }
    expect(topSum / tops).toBeGreaterThan(footSum / foot);
  });
});

describe("a tilted view with standing hills", () => {
  it("hands the map's mountain areas, and no other kind, to the block layer", () => {
    const map: EngineMap = smallTown();
    map.blockedAreas.push({ id: "fell", kind: "mountain", polygon: oval });
    map.blockedAreas.push({ id: "pond", kind: "water", polygon: oval.map((p) => ({ x: p.x + 300, y: p.y })) });
    const count = (hills: boolean): number => {
      const view = TiltedView.create(map, { width: 300, height: 300, blockDetail: { hills } });
      if (isViewError(view)) throw new Error(view.message);
      const frames: BlockLayerFrame[] = [];
      view.setBlockLayer({ paint: (f) => (frames.push(f), { the: "picture" }), destroy: () => undefined });
      view.draw(new RecordingCanvas(), { position: { x: 10, y: 0, headingDegrees: 0 } }, 0);
      return frames[0]!.mesh().vertexCount;
    };
    const withHills = count(true);
    const without = count(false);
    const one = buildBlockMesh([], DEFAULT_STYLE, resolveBlockDetail({ hills: true }), { hills: [oval] }).vertexCount;
    expect(withHills - without).toBe(one);
  });
});
