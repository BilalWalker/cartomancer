// The facades option of the block mesh: more than plain faces on the
// graphics card, nothing more in canvas 2D.

import { describe, expect, it } from "vitest";

import type { PropData } from "../../src/index.js";
import { blockDetailKey, drawRaisedBlocks, resolveBlockDetail, type RaisedBlock } from "../../src/views/block-drawing.js";
import {
  buildBlockMesh,
  FACADE_FLOOR,
  hexColorBytes,
  WALL_FOOT_SHADE,
  PANE_HEAD,
  PANE_OUT,
  PANE_SILL,
} from "../../src/views/block-mesh.js";
import { propFootprintCorners } from "../../src/views/tilted-ground.js";
import { createCamera } from "../../src/views/camera.js";
import { RecordingCanvas } from "../../src/views/recording-canvas.js";
import { DEFAULT_STYLE } from "../../src/views/style.js";
import { isViewError } from "../../src/views/view-errors.js";

const box: PropData = { id: "b", kind: "building", x: 10, y: 20, width: 8, height: 6, rotationDegrees: 0 };

/** Every vertex of a mesh: its height and its colour. */
function vertices(mesh: ReturnType<typeof buildBlockMesh>): { h: number; color: number[] }[] {
  const out: { h: number; color: number[] }[] = [];
  for (let v = 0; v < mesh.vertexCount; v++) {
    out.push({ h: mesh.positions[v * 3 + 2]!, color: [...mesh.colors.slice(v * 4, v * 4 + 4)] });
  }
  return out;
}

describe("the facades option", () => {
  it("is off by default and goes into the cache key when on", () => {
    expect(resolveBlockDetail(undefined).facades).toBeUndefined();
    expect(resolveBlockDetail({ facades: true }).facades).toBe(true);
    expect(resolveBlockDetail({ facades: false }).facades).toBeUndefined();
    expect(blockDetailKey(resolveBlockDetail({ facades: true }))).toBe("w0r0s0f1");
  });

  it("makes each wall darker at the ground: the foot in WALL_FOOT_SHADE of the wall colour, the top in the wall colour", () => {
    const mesh = buildBlockMesh([{ prop: box, height: 12 }], DEFAULT_STYLE, resolveBlockDetail({ facades: true }));
    const side = hexColorBytes(DEFAULT_STYLE.raisedBlockSideColor)!;
    const foot = [Math.round(side[0] * WALL_FOOT_SHADE), Math.round(side[1] * WALL_FOOT_SHADE), Math.round(side[2] * WALL_FOOT_SHADE), side[3]];
    const all = vertices(mesh);
    const ground = all.filter((v) => v.h === 0);
    expect(ground.length).toBeGreaterThan(0);
    for (const v of ground) expect(v.color).toEqual(foot);
    // The wall tops and the roof keep their colours.
    const roof = hexColorBytes(DEFAULT_STYLE.raisedBlockTopColor)!;
    for (const v of all.filter((v) => v.h === 12)) expect([[...side], [...roof]]).toContainEqual(v.color);
  });

  it("puts a row of glass panes on each whole floor of each wall, a little out from the wall", () => {
    // 8 by 6 and 12 high: three floors, one pane across each wall.
    const mesh = buildBlockMesh([{ prop: box, height: 12 }], DEFAULT_STYLE, resolveBlockDetail({ facades: true }));
    const plainCount = buildBlockMesh([{ prop: box, height: 12 }], DEFAULT_STYLE, resolveBlockDetail(undefined)).vertexCount;
    expect(mesh.vertexCount).toBe(plainCount + 4 * 3 * 6);
    const corners = propFootprintCorners(box);
    const minX = Math.min(...corners.map((c) => c.x));
    const maxX = Math.max(...corners.map((c) => c.x));
    const minY = Math.min(...corners.map((c) => c.y));
    const maxY = Math.max(...corners.map((c) => c.y));
    const sills = new Set<number>();
    let paneVertices = 0;
    for (let v = 0; v < mesh.vertexCount; v++) {
      const x = mesh.positions[v * 3]!;
      const y = mesh.positions[v * 3 + 1]!;
      const h = mesh.positions[v * 3 + 2]!;
      // Walls and the roof are at 0 and 12; every other height is a pane's.
      if (h === 0 || h === 12) continue;
      paneVertices += 1;
      // Just outside the footprint, on one of its sides.
      const out = Math.max(minX - x, x - maxX, minY - y, y - maxY);
      expect(out).toBeCloseTo(PANE_OUT, 5);
      const floor = Math.floor(h / FACADE_FLOOR);
      expect([floor * FACADE_FLOOR + PANE_SILL, floor * FACADE_FLOOR + PANE_HEAD].some((e) => Math.abs(e - h) < 1e-4)).toBe(true);
      if (Math.abs(h - (floor * FACADE_FLOOR + PANE_SILL)) < 1e-4) sills.add(floor);
    }
    expect(paneVertices).toBe(4 * 3 * 6);
    expect([...sills].sort()).toEqual([0, 1, 2]);
  });

  it("gives no panes to a block lower than a floor, or to a wall too short for one", () => {
    const low = buildBlockMesh([{ prop: box, height: 3 }], DEFAULT_STYLE, resolveBlockDetail({ facades: true }));
    expect(low.vertexCount).toBe(buildBlockMesh([{ prop: box, height: 3 }], DEFAULT_STYLE, resolveBlockDetail(undefined)).vertexCount);
    const narrow: PropData = { ...box, width: 3, height: 3 };
    const thin = buildBlockMesh([{ prop: narrow, height: 12 }], DEFAULT_STYLE, resolveBlockDetail({ facades: true }));
    expect(thin.vertexCount).toBe(buildBlockMesh([{ prop: narrow, height: 12 }], DEFAULT_STYLE, resolveBlockDetail(undefined)).vertexCount);
  });

  it("leaves the mesh as it was without the option", () => {
    const plain = buildBlockMesh([{ prop: box, height: 12 }], DEFAULT_STYLE, resolveBlockDetail(undefined));
    const side = [...hexColorBytes(DEFAULT_STYLE.raisedBlockSideColor)!];
    for (const v of vertices(plain).filter((v) => v.h === 0)) expect(v.color).toEqual(side);
  });

  it("changes nothing in canvas 2D drawing", () => {
    const camera = createCamera({ centerX: 0, centerY: 0, zoom: 2, rotationDegrees: 20, viewportWidth: 400, viewportHeight: 300 });
    if (isViewError(camera)) throw new Error(camera.message);
    const view = { camera, tiltAngleDegrees: 45 };
    const block: RaisedBlock = { id: "a", ground: { x: 0, y: -30 }, prop: { ...box, x: 0, y: -30 }, height: 10 };
    const calls = (facades: boolean): string => {
      const rec = new RecordingCanvas();
      drawRaisedBlocks(rec, [block], view, DEFAULT_STYLE, resolveBlockDetail({ shading: true, facades }));
      return JSON.stringify(rec.getCalls().map((c) => [c.op, c.args, c.state.fillColor]));
    };
    expect(calls(true)).toBe(calls(false));
  });
});
