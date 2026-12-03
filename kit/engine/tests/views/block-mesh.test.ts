// The clip matrix and the block mesh that a graphics card draws the raised
// blocks with: the matrix must put every point where projectTilted puts it,
// and the mesh must hold the faces and colours drawRaisedBlocks fills.

import { describe, expect, it } from "vitest";

import type { PropData } from "../../src/index.js";
import { resolveBlockDetail, roofRise, shadeColor, SHADOW_DIRECTION, SHADOW_LENGTH_FRACTION, wallLights } from "../../src/views/block-drawing.js";
import { buildBlockMesh, hexColorBytes, MESH_FALLBACK_COLOR } from "../../src/views/block-mesh.js";
import { createCamera } from "../../src/views/camera.js";
import { DEFAULT_STYLE } from "../../src/views/style.js";
import { propFootprintCorners } from "../../src/views/tilted-ground.js";
import { CLIP_FAR_FRACTION, NEAR_CLIP_FRACTION, focalDistanceFor, projectTilted, tiltedClipMatrix } from "../../src/views/tilted-projection.js";
import { isViewError } from "../../src/views/view-errors.js";

function cameraOf(rotationDegrees: number, zoom: number, width = 800, height = 600) {
  const camera = createCamera({ centerX: 40, centerY: -25, zoom, rotationDegrees, viewportWidth: width, viewportHeight: height });
  if (isViewError(camera)) throw new Error(camera.message);
  return camera;
}

/** Applies a column-major 4 by 4 matrix to (x, y, h, 1). */
function apply(m: Float32Array, x: number, y: number, h: number): [number, number, number, number] {
  const row = (r: number): number => m[r]! * x + m[4 + r]! * y + m[8 + r]! * h + m[12 + r]!;
  return [row(0), row(1), row(2), row(3)];
}

describe("tiltedClipMatrix", () => {
  it("puts every point where projectTilted puts it, for any turn, zoom, tilt and height", () => {
    let seed = 11;
    const random = (): number => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return seed / 2147483648;
    };
    let checked = 0;
    for (const tilt of [20, 35, 50, 70]) {
      for (const [turn, zoom] of [[0, 1], [37, 2.5], [-140, 0.4], [90, 6]] as const) {
        const camera = cameraOf(turn, zoom);
        const matrix = tiltedClipMatrix(camera, tilt);
        if (isViewError(matrix)) throw new Error(matrix.message);
        for (let k = 0; k < 60; k++) {
          const x = 40 + (random() - 0.5) * 600 / zoom;
          const y = -25 + (random() - 0.5) * 600 / zoom;
          const h = random() < 0.3 ? 0 : random() * 80;
          const screen = projectTilted({ x, y }, h, tilt, camera);
          if (isViewError(screen)) continue;
          const [cx, cy, , cw] = apply(matrix, x, y, h);
          expect(cw).toBeGreaterThan(0);
          // Float32 holds about seven digits: a hundredth of a pixel on this screen.
          expect((cx / cw + 1) * 400, `x at tilt ${tilt}`).toBeCloseTo(screen.x, 1);
          expect((1 - cy / cw) * 300, `y at tilt ${tilt}`).toBeCloseTo(screen.y, 1);
          checked += 1;
        }
      }
    }
    expect(checked).toBeGreaterThan(400);
  });

  it("gives depth from -1 at the near clip to 1 at the far clip, growing with the ground's depth and not with height", () => {
    const camera = cameraOf(0, 1);
    const tilt = 40;
    const matrix = tiltedClipMatrix(camera, tilt);
    if (isViewError(matrix)) throw new Error(matrix.message);
    const depthAt = (y: number, h = 0): number => {
      const [, , z, w] = apply(matrix, 40, y, h);
      return z / w;
    };
    // North is up the screen: a smaller y is farther away.
    expect(depthAt(-200)).toBeGreaterThan(depthAt(-100));
    expect(depthAt(-100)).toBeGreaterThan(depthAt(0));
    expect(depthAt(-100, 50)).toBeCloseTo(depthAt(-100), 6);
    // w is the depth the lens divides by; the two clips are fixed shares of the focal distance.
    const f = focalDistanceFor(tilt, 600);
    if (isViewError(f)) throw new Error(f.message);
    const cos = Math.cos((tilt * Math.PI) / 180);
    const yAtDepth = (z: number): number => -25 - (z - f) / cos;
    expect(depthAt(yAtDepth(NEAR_CLIP_FRACTION * f))).toBeCloseTo(-1, 4);
    expect(depthAt(yAtDepth(CLIP_FAR_FRACTION * f))).toBeCloseTo(1, 4);
  });

  it("refuses a tilt outside the range", () => {
    expect(isViewError(tiltedClipMatrix(cameraOf(0, 1), 5))).toBe(true);
  });
});

describe("hexColorBytes", () => {
  it("reads the three hex forms and nothing else", () => {
    expect(hexColorBytes("#fff")).toEqual([255, 255, 255, 255]);
    expect(hexColorBytes("#102030")).toEqual([16, 32, 48, 255]);
    expect(hexColorBytes("#10203040")).toEqual([16, 32, 48, 64]);
    expect(hexColorBytes("red")).toBeUndefined();
    expect(hexColorBytes("#12345")).toBeUndefined();
  });
});

describe("buildBlockMesh", () => {
  const box: PropData = { id: "b", kind: "building", x: 10, y: 20, width: 8, height: 6, rotationDegrees: 30 };
  const plain = resolveBlockDetail(undefined);
  const trianglesOf = (mesh: ReturnType<typeof buildBlockMesh>) => {
    const out: { points: [number, number, number][]; color: number[] }[] = [];
    for (let v = 0; v < mesh.vertexCount; v += 3) {
      const points: [number, number, number][] = [];
      for (let k = 0; k < 3; k++) points.push([mesh.positions[(v + k) * 3]!, mesh.positions[(v + k) * 3 + 1]!, mesh.positions[(v + k) * 3 + 2]!]);
      out.push({ points, color: [...mesh.colors.slice(v * 4, v * 4 + 4)] });
    }
    return out;
  };

  it("makes four walls and a roof of a box: ten triangles, on the footprint's corners", () => {
    const mesh = buildBlockMesh([{ prop: box, height: 12 }], DEFAULT_STYLE, plain);
    expect(mesh.vertexCount).toBe(30);
    expect(mesh.positions).toHaveLength(90);
    expect(mesh.colors).toHaveLength(120);
    const corners = propFootprintCorners(box);
    const triangles = trianglesOf(mesh);
    for (const t of triangles) {
      for (const [x, y, h] of t.points) {
        expect(corners.some((c) => Math.abs(c.x - x) < 1e-4 && Math.abs(c.y - y) < 1e-4)).toBe(true);
        expect(h === 0 || h === 12).toBe(true);
      }
    }
    // The roof: two triangles, all at the block's height, in the roof colour.
    const roof = triangles.filter((t) => t.points.every((p) => p[2] === 12));
    expect(roof).toHaveLength(2);
    expect(roof[0]!.color).toEqual([...hexColorBytes(DEFAULT_STYLE.raisedBlockTopColor)!]);
    // The walls: each touches the ground, in the side colour.
    const walls = triangles.filter((t) => t.points.some((p) => p[2] === 0));
    expect(walls).toHaveLength(8);
    for (const wall of walls) expect(wall.color).toEqual([...hexColorBytes(DEFAULT_STYLE.raisedBlockSideColor)!]);
  });

  it("uses the block's own colours, and the fallback for a colour that is not hex", () => {
    const own = buildBlockMesh([{ prop: { ...box, color: "#112233", sideColor: "#445566" }, height: 5 }], DEFAULT_STYLE, plain);
    const triangles = trianglesOf(own);
    expect(triangles.filter((t) => t.points.every((p) => p[2] === 5))[0]!.color).toEqual([0x11, 0x22, 0x33, 255]);
    expect(triangles.filter((t) => t.points.some((p) => p[2] === 0))[0]!.color).toEqual([0x44, 0x55, 0x66, 255]);
    const named = buildBlockMesh([{ prop: { ...box, color: "tomato" }, height: 5 }], DEFAULT_STYLE, plain);
    expect(trianglesOf(named).filter((t) => t.points.every((p) => p[2] === 5))[0]!.color).toEqual([
      ...(hexColorBytes(DEFAULT_STYLE.raisedBlockTopColor) ?? MESH_FALLBACK_COLOR),
    ]);
  });

  it("lights each wall as drawRaisedBlocks does when shading is on", () => {
    const mesh = buildBlockMesh([{ prop: box, height: 12 }], DEFAULT_STYLE, resolveBlockDetail({ shading: true }));
    const corners = propFootprintCorners(box);
    const lights = wallLights(corners);
    const walls = trianglesOf(mesh).filter((t) => t.points.some((p) => p[2] === 0));
    const expected = lights.map((step) => [...hexColorBytes(shadeColor(DEFAULT_STYLE.raisedBlockSideColor, step))!]);
    // Two triangles a wall, in wall order.
    walls.forEach((wall, index) => expect(wall.color).toEqual(expected[Math.floor(index / 2)]));
    expect(new Set(walls.map((w) => w.color.join())).size).toBeGreaterThan(1);
  });

  it("gives a house a gabled roof when roofs is on: a ridge above the walls, and a flat roof to other kinds", () => {
    const house: PropData = { ...box, kind: "house" };
    const detail = resolveBlockDetail({ roofs: true });
    const rise = roofRise(propFootprintCorners(house));
    expect(rise).toBeGreaterThan(0);
    const mesh = buildBlockMesh([{ prop: house, height: 6 }], DEFAULT_STYLE, detail);
    // Eight wall triangles, two slopes of two, two gables of one.
    expect(mesh.vertexCount).toBe((8 + 4 + 2) * 3);
    const heights = new Set<number>();
    for (let v = 0; v < mesh.vertexCount; v++) heights.add(Math.round(mesh.positions[v * 3 + 2]! * 1000) / 1000);
    expect([...heights].sort((a, b) => a - b)).toEqual([0, 6, Math.round((6 + rise) * 1000) / 1000]);
    expect(buildBlockMesh([{ prop: box, height: 6 }], DEFAULT_STYLE, detail).vertexCount).toBe(30);
  });

  it("has no shadows unless the detail asks, then one outline a block, flat on the ground, reaching to the south-east", () => {
    expect(buildBlockMesh([{ prop: box, height: 12 }], DEFAULT_STYLE, plain).shadowVertexCount).toBe(0);
    const upright: PropData = { ...box, rotationDegrees: 0 };
    const mesh = buildBlockMesh([{ prop: upright, height: 20 }, { prop: { ...upright, id: "c", x: 200 }, height: 0 }], DEFAULT_STYLE, resolveBlockDetail({ shadow: true }));
    // A rectangle swept along a diagonal has six corners: four triangles. The block of no height throws none.
    expect(mesh.shadowVertexCount).toBe(12);
    const xs: number[] = [];
    const ys: number[] = [];
    for (let v = 0; v < mesh.shadowVertexCount; v++) {
      xs.push(mesh.shadowPositions[v * 3]!);
      ys.push(mesh.shadowPositions[v * 3 + 1]!);
      expect(mesh.shadowPositions[v * 3 + 2]).toBe(0);
    }
    const reach = SHADOW_LENGTH_FRACTION * 20;
    expect(Math.min(...xs)).toBeCloseTo(10 - 4, 4);
    expect(Math.max(...xs)).toBeCloseTo(10 + 4 + SHADOW_DIRECTION.x * reach, 4);
    expect(Math.max(...ys)).toBeCloseTo(20 + 3 + SHADOW_DIRECTION.y * reach, 4);
    expect([...mesh.shadowColor]).toEqual([...hexColorBytes(DEFAULT_STYLE.raisedBlockShadowColor)!]);
  });

  it("draws a block of no height as its roof on the ground, and skips a footprint that is not finite", () => {
    const flat = buildBlockMesh([{ prop: box, height: 0 }], DEFAULT_STYLE, plain);
    expect(flat.vertexCount).toBe(6);
    expect([...flat.positions].filter((_, i) => i % 3 === 2).every((h) => h === 0)).toBe(true);
    expect(buildBlockMesh([{ prop: { ...box, x: Number.NaN }, height: 4 }], DEFAULT_STYLE, plain).vertexCount).toBe(0);
    expect(buildBlockMesh([], DEFAULT_STYLE, plain).vertexCount).toBe(0);
  });
});
