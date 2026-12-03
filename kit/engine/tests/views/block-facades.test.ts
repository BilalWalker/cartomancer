// The facades option of the block mesh: more than plain faces on the
// graphics card, nothing more in canvas 2D.

import { describe, expect, it } from "vitest";

import type { PropData } from "../../src/index.js";
import { blockDetailKey, drawRaisedBlocks, resolveBlockDetail, type RaisedBlock } from "../../src/views/block-drawing.js";
import {
  buildBlockMesh,
  FACADE_FLOOR,
  PARAPET_HEIGHT,
  ROOFTOP_BOX_HEIGHT,
  ROOFTOP_MIN_HEIGHT,
  setbackOf,
  SETBACK_MIN_HEIGHT,
  SETBACK_MIN_SIDE,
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
    expect(all.some((v) => v.h === 12 && v.color.join() === [...side].join())).toBe(true);
    expect(all.some((v) => v.h === 12 && v.color.join() === [...roof].join())).toBe(true);
  });

  it("puts a row of glass panes on each whole floor of each wall, a little out from the wall", () => {
    // 8 by 6 and 12 high: three floors, one pane across each wall.
    const mesh = buildBlockMesh([{ prop: box, height: 12 }], DEFAULT_STYLE, resolveBlockDetail({ facades: true }));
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
      // Walls are at 0 and 12, the roof and its rim at 12 and above; every other height is a pane's.
      if (h === 0 || h >= 12) continue;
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
    // Panes are the only vertices strictly between the ground and the top of the walls.
    const panes = (prop: PropData, height: number): number =>
      vertices(buildBlockMesh([{ prop, height }], DEFAULT_STYLE, resolveBlockDetail({ facades: true }))).filter((v) => v.h > 0 && v.h < height).length;
    expect(panes(box, 12)).toBeGreaterThan(0);
    expect(panes(box, 3)).toBe(0);
    expect(panes({ ...box, width: 3, height: 3 }, 12)).toBe(0);
  });

  it("puts a rim round a flat roof: outer face in the wall colour, inner face and top in shades of the roof", () => {
    const mesh = buildBlockMesh([{ prop: box, height: 12 }], DEFAULT_STYLE, resolveBlockDetail({ facades: true }));
    const top = vertices(mesh).filter((v) => Math.abs(v.h - (12 + PARAPET_HEIGHT)) < 1e-4);
    // Per side: the outer and inner faces have two top corners each (two triangles, three of six at the top), the top band six.
    expect(top).toHaveLength(4 * (3 + 3 + 6));
    const side = [...hexColorBytes(DEFAULT_STYLE.raisedBlockSideColor)!];
    expect(top.some((v) => v.color.join() === side.join())).toBe(true);
    // No vertex of the rim reaches higher, and no box stands on this small roof.
    expect(Math.max(...vertices(mesh).map((v) => v.h))).toBeCloseTo(12 + PARAPET_HEIGHT, 5);
  });

  it("puts small boxes on a large roof of a tall block, the same for the same id, and none on a house's pitched roof", () => {
    const big: PropData = { ...box, id: "tower-1", width: 16, height: 14 };
    const detail = resolveBlockDetail({ facades: true, roofs: true });
    const highest = (prop: PropData, height: number): number =>
      Math.max(...vertices(buildBlockMesh([{ prop, height }], DEFAULT_STYLE, detail)).map((v) => v.h));
    expect(highest(big, 20)).toBeCloseTo(20 + ROOFTOP_BOX_HEIGHT, 5);
    const once = buildBlockMesh([{ prop: big, height: 20 }], DEFAULT_STYLE, detail);
    const again = buildBlockMesh([{ prop: big, height: 20 }], DEFAULT_STYLE, detail);
    expect([...again.positions]).toEqual([...once.positions]);
    // Too low for boxes: the rim only.
    expect(highest(big, ROOFTOP_MIN_HEIGHT - 1)).toBeCloseTo(ROOFTOP_MIN_HEIGHT - 1 + PARAPET_HEIGHT, 5);
    // A house keeps its gabled roof, with no rim or boxes.
    const house = buildBlockMesh([{ prop: { ...big, kind: "house" }, height: 20 }], DEFAULT_STYLE, detail);
    const plainHouse = buildBlockMesh([{ prop: { ...big, kind: "house" }, height: 20 }], DEFAULT_STYLE, resolveBlockDetail({ roofs: true }));
    const houseTop = Math.max(...vertices(house).map((v) => v.h));
    expect(houseTop).toBeCloseTo(Math.max(...vertices(plainHouse).map((v) => v.h)), 5);
  });

  it("steps a tall, wide block in at a whole floor, with a lower roof and rim round the narrower top", () => {
    const tower: PropData = { ...box, id: "t", width: 20, height: 14 };
    const corners = propFootprintCorners(tower);
    expect(setbackOf(corners, SETBACK_MIN_HEIGHT - 1)).toBeUndefined();
    expect(setbackOf(propFootprintCorners({ ...tower, height: SETBACK_MIN_SIDE - 1 }), 40)).toBeUndefined();
    const step = setbackOf(corners, 30)!;
    expect(step.at % FACADE_FLOOR).toBe(0);
    expect(step.at).toBeGreaterThan(0);
    expect(step.at).toBeLessThan(30 - FACADE_FLOOR + 1e-9);
    // The top is inside the footprint on every side.
    const xs = corners.map((c) => c.x);
    const ys = corners.map((c) => c.y);
    for (const c of step.corners) {
      expect(c.x).toBeGreaterThan(Math.min(...xs));
      expect(c.x).toBeLessThan(Math.max(...xs));
      expect(c.y).toBeGreaterThan(Math.min(...ys));
      expect(c.y).toBeLessThan(Math.max(...ys));
    }
    const all = vertices(buildBlockMesh([{ prop: tower, height: 30 }], DEFAULT_STYLE, resolveBlockDetail({ facades: true })));
    // The lower roof's rim, and the top's walls reaching the full height.
    expect(all.some((v) => Math.abs(v.h - (step.at + PARAPET_HEIGHT)) < 1e-4)).toBe(true);
    expect(all.some((v) => Math.abs(v.h - 30) < 1e-4)).toBe(true);
    // A house with a pitched roof keeps its footprint whatever its height.
    const house = vertices(buildBlockMesh([{ prop: { ...tower, kind: "house" }, height: 30 }], DEFAULT_STYLE, resolveBlockDetail({ facades: true, roofs: true })));
    expect(house.some((v) => Math.abs(v.h - (step.at + PARAPET_HEIGHT)) < 1e-4)).toBe(false);
  });

  it("keeps a lightened colour within a byte", () => {
    const orange: PropData = { ...box, color: "#f4a261" };
    const mesh = buildBlockMesh([{ prop: orange, height: 12 }], DEFAULT_STYLE, resolveBlockDetail({ facades: true }));
    const rimTop = vertices(mesh).filter((v) => Math.abs(v.h - (12 + PARAPET_HEIGHT)) < 1e-4 && v.color[0] === 255);
    expect(rimTop.length).toBeGreaterThan(0);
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
