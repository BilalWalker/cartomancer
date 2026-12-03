// groundLens: projectTilted for many points of one frame. It must give the
// very same numbers, and nothing where projectTilted gives an error.

import { describe, expect, it } from "vitest";

import { createCamera, worldToScreen } from "../../src/views/camera.js";
import { projectGroundPolygon } from "../../src/views/tilted-ground.js";
import { groundLens, projectTilted } from "../../src/views/tilted-projection.js";
import { isViewError } from "../../src/views/view-errors.js";

function cameraOf(rotationDegrees: number, zoom: number) {
  const camera = createCamera({ centerX: 120, centerY: -40, zoom, rotationDegrees, viewportWidth: 800, viewportHeight: 600 });
  if (isViewError(camera)) throw new Error(camera.message);
  return camera;
}

describe("groundLens", () => {
  it("gives the same screen point as projectTilted, to the last bit, and the same depth as the flat camera", () => {
    let seed = 3;
    const random = (): number => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return seed / 2147483648;
    };
    let same = 0;
    let refused = 0;
    for (const tilt of [20, 35, 50, 70]) {
      for (const [turn, zoom] of [[0, 1], [37, 2.5], [-140, 0.4], [90, 6], [720.5, 1.5]] as const) {
        const camera = cameraOf(turn, zoom);
        const lens = groundLens(camera, tilt);
        if (isViewError(lens)) throw new Error(lens.message);
        for (let k = 0; k < 80; k++) {
          const x = 120 + (random() - 0.5) * 1600 / zoom;
          const y = -40 + (random() - 0.5) * 1600 / zoom;
          const h = random() < 0.4 ? 0 : random() * 60;
          const expected = projectTilted({ x, y }, h, tilt, camera);
          const got = lens.project(x, y, h);
          if (isViewError(expected)) {
            expect(got).toBeUndefined();
            refused += 1;
          } else {
            expect(got).toEqual(expected);
            same += 1;
          }
          const flat = worldToScreen(camera, { x, y });
          if (isViewError(flat)) throw new Error(flat.message);
          expect(lens.depth(x, y)).toBe(300 - flat.y);
        }
      }
    }
    // Both answers were met: points in range, and points behind the near clip.
    expect(same).toBeGreaterThan(800);
    expect(refused).toBeGreaterThan(20);
  });

  it("is refused for a tilt or a camera projectTilted refuses", () => {
    expect(isViewError(groundLens(cameraOf(0, 1), 5))).toBe(true);
    expect(isViewError(groundLens({ ...cameraOf(0, 1), zoom: 0 }, 35))).toBe(true);
  });
});

describe("a ground polygon wholly in range", () => {
  it("is projected point for point, in order, as projectTilted puts each corner", () => {
    const camera = cameraOf(15, 2);
    const tilt = 40;
    const square = [{ x: 100, y: -60 }, { x: 140, y: -60 }, { x: 140, y: -20 }, { x: 100, y: -20 }];
    const result = projectGroundPolygon(square, { camera, tiltAngleDegrees: tilt });
    if (isViewError(result)) throw new Error(result.message);
    expect(result.tooNear).toBe(false);
    expect(result.screen).toEqual(square.map((p) => projectTilted(p, 0, tilt, camera)));
  });

  it("is still clipped when a corner lies behind the near clip, and is nothing with a corner that is not finite", () => {
    const camera = cameraOf(0, 2);
    const view = { camera, tiltAngleDegrees: 40 };
    // South is down the screen and towards the viewer: this one reaches far behind the eye.
    const long = [{ x: 100, y: -60 }, { x: 140, y: -60 }, { x: 140, y: 4000 }, { x: 100, y: 4000 }];
    const clipped = projectGroundPolygon(long, view);
    if (isViewError(clipped)) throw new Error(clipped.message);
    expect(clipped.tooNear).toBe(true);
    expect(clipped.screen!.length).toBeGreaterThanOrEqual(4);
    for (const p of clipped.screen!) expect(Number.isFinite(p.x) && Number.isFinite(p.y)).toBe(true);
    const bad = projectGroundPolygon([{ x: 100, y: -60 }, { x: Number.NaN, y: -60 }, { x: 140, y: -20 }], view);
    if (isViewError(bad)) throw new Error(bad.message);
    expect(bad.screen).toBeUndefined();
  });
});
