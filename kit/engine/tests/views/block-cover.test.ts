// blockCover: which screen points a raised block stands on, as the eye sees
// it. The street names use it to stay off a building in front of a street.

import { describe, expect, it } from "vitest";

import type { PropData } from "../../src/index.js";
import { blockCover } from "../../src/views/block-drawing.js";
import { createCamera } from "../../src/views/camera.js";
import { projectTilted } from "../../src/views/tilted-projection.js";
import { isViewError } from "../../src/views/view-errors.js";

const TILT = 50;

function view() {
  const camera = createCamera({ centerX: 0, centerY: 0, zoom: 2, rotationDegrees: 0, viewportWidth: 800, viewportHeight: 600 });
  if (isViewError(camera)) throw new Error(camera.message);
  return { camera, tiltAngleDegrees: TILT };
}

function at(x: number, y: number, height = 0): { x: number; y: number } {
  const s = projectTilted({ x, y }, height, TILT, view().camera);
  if (isViewError(s)) throw new Error(s.message);
  return s;
}

/** A block 40 by 40 round the map's middle, 30 high. */
const prop: PropData = { id: "b", kind: "building", x: 0, y: 0, width: 40, height: 40, rotationDegrees: 0 };
const block = { prop, height: 30 };

describe("blockCover", () => {
  it("is true on the block's base and on its roof, as they lie on the screen", () => {
    const covered = blockCover(() => [block], view());
    const base = at(0, 0);
    const roof = at(0, 0, 30);
    expect(covered(base.x, base.y)).toBe(true);
    expect(covered(roof.x, roof.y)).toBe(true);
  });

  it("is true for the ground behind the block that its wall hides, and false in front of it and beside it", () => {
    const covered = blockCover(() => [block], view());
    // North is up the screen: a point just north of the block lies behind it, under its roof on the screen.
    const behind = at(0, -30);
    const roofEdge = at(0, -20, 30);
    expect(roofEdge.y).toBeLessThan(behind.y);
    expect(covered(behind.x, behind.y)).toBe(true);
    const inFront = at(0, 30);
    expect(covered(inFront.x, inFront.y)).toBe(false);
    const beside = at(60, 0);
    expect(covered(beside.x, beside.y)).toBe(false);
    const farBehind = at(0, -200);
    expect(covered(farBehind.x, farBehind.y)).toBe(false);
  });

  it("is false everywhere with no block, and a taller block hides more", () => {
    const none = blockCover(() => [], view());
    const base = at(0, 0);
    expect(none(base.x, base.y)).toBe(false);
    const p = at(0, -70);
    expect(blockCover(() => [block], view())(p.x, p.y)).toBe(false);
    expect(blockCover(() => [{ prop, height: 90 }], view())(p.x, p.y)).toBe(true);
  });

  it("asks for the blocks once, and only when a point is tested", () => {
    let asked = 0;
    const covered = blockCover(() => {
      asked += 1;
      return [block];
    }, view());
    expect(asked).toBe(0);
    covered(1, 1);
    covered(2, 2);
    expect(asked).toBe(1);
  });

  it("agrees, for a town of blocks, with testing every face of every block", () => {
    // A check that shares nothing with blockCover's search: the point is on a block when it is
    // in the base, the roof or one of the walls, as they are projected.
    const inPolygon = (poly: { x: number; y: number }[], x: number, y: number): boolean => {
      let odd = false;
      for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
        const a = poly[i]!;
        const b = poly[j]!;
        if (a.y > y !== b.y > y && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) odd = !odd;
      }
      return odd;
    };
    let seed = 7;
    const random = (): number => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return seed / 2147483648;
    };
    for (const tilt of [30, 50, 65]) {
      const camera = createCamera({ centerX: 0, centerY: 0, zoom: 1.5, rotationDegrees: 20, viewportWidth: 800, viewportHeight: 600 });
      if (isViewError(camera)) throw new Error(camera.message);
      const blocks = Array.from({ length: 120 }, (_, i) => ({
        prop: {
          id: `b${i}`,
          kind: "building",
          x: random() * 500 - 250,
          y: random() * 400 - 200,
          width: 8 + random() * 40,
          height: 8 + random() * 40,
          rotationDegrees: random() * 90,
        } as PropData,
        height: 5 + random() * 70,
      }));
      const faces: { x: number; y: number }[][] = [];
      for (const block of blocks) {
        const rad = (block.prop.rotationDegrees * Math.PI) / 180;
        const corners = [
          [-1, -1],
          [1, -1],
          [1, 1],
          [-1, 1],
        ].map(([sx, sy]) => {
          const dx = (sx! * block.prop.width) / 2;
          const dy = (sy! * block.prop.height) / 2;
          return { x: block.prop.x + dx * Math.cos(rad) - dy * Math.sin(rad), y: block.prop.y + dx * Math.sin(rad) + dy * Math.cos(rad) };
        });
        const project = (h: number) =>
          corners.map((c) => {
            const s = projectTilted(c, h, tilt, camera);
            if (isViewError(s)) throw new Error(s.message);
            return s;
          });
        const base = project(0);
        const top = project(block.height);
        faces.push(base, top);
        for (let i = 0; i < 4; i++) faces.push([base[i]!, base[(i + 1) % 4]!, top[(i + 1) % 4]!, top[i]!]);
      }
      const covered = blockCover(() => blocks, { camera, tiltAngleDegrees: tilt });
      let on = 0;
      for (let k = 0; k < 600; k++) {
        const x = random() * 800;
        const y = 80 + random() * 520;
        const expected = faces.some((face) => inPolygon(face, x, y));
        if (expected) on += 1;
        expect(covered(x, y), `tilt ${tilt} at ${x}, ${y}`).toBe(expected);
      }
      // The points fall both on blocks and beside them, so both answers are tried.
      expect(on).toBeGreaterThan(50);
      expect(on).toBeLessThan(550);
    }
  });
});
