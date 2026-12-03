import { describe, expect, it } from "vitest";

import type { EngineMap } from "../../src/types.js";
import { FullMap } from "../../src/views/full-map.js";
import { projectTilted, unprojectTilted } from "../../src/views/tilted-projection.js";
import { isViewError } from "../../src/views/view-errors.js";
import { smallTown } from "./helpers/small-town.js";

function create(options: Parameters<typeof FullMap.create>[1] = {}, map: EngineMap = smallTown()): FullMap {
  const view = FullMap.create(map, { width: 400, height: 300, ...options });
  if (isViewError(view)) throw new Error(view.message);
  return view;
}

const MIDDLE = { x: 200, y: 150 };

function groundUnderMiddle(view: FullMap): { x: number; y: number } {
  const tilt = view.getTiltAngle();
  if (tilt === undefined) throw new Error("flat");
  const ground = unprojectTilted(MIDDLE, tilt, view.getCamera());
  if (isViewError(ground)) throw new Error(ground.message);
  return ground;
}

describe("turning the full map", () => {
  it("keeps north up until it is turned, and fit puts north up again", () => {
    const view = create({ tilted: true, tiltAngleDegrees: 45 });
    expect(view.getCamera().rotationDegrees).toBe(0);
    view.pan(20, 10);
    view.zoomAt(MIDDLE, 1.5);
    expect(view.getCamera().rotationDegrees).toBe(0);
    expect(isViewError(view.rotateBy(30))).toBe(false);
    expect(view.getCamera().rotationDegrees).toBe(30);
    view.pan(15, -5);
    view.zoomAt({ x: 120, y: 200 }, 1.2);
    expect(view.getCamera().rotationDegrees).toBe(30);
    view.fit();
    expect(view.getCamera().rotationDegrees).toBe(0);
  });

  it("turns about the ground in the middle of the view, tilted", () => {
    const view = create({ tilted: true, tiltAngleDegrees: 50 });
    view.zoomAt(MIDDLE, 2);
    const before = groundUnderMiddle(view);
    view.rotateBy(75);
    const after = groundUnderMiddle(view);
    expect(after.x).toBeCloseTo(before.x, 6);
    expect(after.y).toBeCloseTo(before.y, 6);
    // Another ground point did move on the screen.
    const camera = view.getCamera();
    const other = projectTilted({ x: before.x + 30, y: before.y }, 0, 50, camera);
    const unturned = projectTilted({ x: before.x + 30, y: before.y }, 0, 50, { ...camera, rotationDegrees: 0 });
    if (isViewError(other) || isViewError(unturned)) throw new Error("projection");
    expect(Math.hypot(other.x - unturned.x, other.y - unturned.y)).toBeGreaterThan(5);
  });

  it("wraps the angle into 0 to 360, turns a flat map too, and refuses a bad angle", () => {
    const view = create();
    view.rotateBy(-45);
    expect(view.getCamera().rotationDegrees).toBe(315);
    view.rotateBy(100);
    expect(view.getCamera().rotationDegrees).toBe(55);
    const centre = { x: view.getCamera().centerX, y: view.getCamera().centerY };
    view.rotateBy(20);
    expect(view.getCamera().centerX).toBe(centre.x);
    expect(view.getCamera().centerY).toBe(centre.y);
    expect(isViewError(view.rotateBy(Number.NaN))).toBe(true);
    expect(view.getCamera().rotationDegrees).toBe(75);
  });

  it("stops following the player", () => {
    const view = create({ tilted: true });
    view.follow();
    expect(view.isFollowing()).toBe(true);
    view.rotateBy(10);
    expect(view.isFollowing()).toBe(false);
  });
});

describe("tilting the full map", () => {
  it("sets the angle and keeps the ground in the middle of the view", () => {
    const view = create({ tilted: true, tiltAngleDegrees: 35 });
    view.zoomAt(MIDDLE, 2);
    view.rotateBy(20);
    const before = groundUnderMiddle(view);
    expect(isViewError(view.setTiltAngle(60))).toBe(false);
    expect(view.getTiltAngle()).toBe(60);
    const after = groundUnderMiddle(view);
    expect(after.x).toBeCloseTo(before.x, 6);
    expect(after.y).toBeCloseTo(before.y, 6);
    expect(view.getCamera().rotationDegrees).toBe(20);
  });

  it("refuses an angle outside 20 to 70 and a flat map, and changes nothing", () => {
    const view = create({ tilted: true, tiltAngleDegrees: 40 });
    const camera = view.getCamera();
    for (const bad of [19, 71, Number.NaN]) expect(isViewError(view.setTiltAngle(bad)), String(bad)).toBe(true);
    expect(view.getTiltAngle()).toBe(40);
    expect(view.getCamera()).toEqual(camera);
    const flat = create();
    expect(flat.getTiltAngle()).toBeUndefined();
    expect(isViewError(flat.setTiltAngle(40))).toBe(true);
  });
});
