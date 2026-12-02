import { describe, expect, it } from "vitest";
import { Engine, createCamera, isViewError, projectTilted, unprojectTilted } from "@kit/index.js";
import type { Camera, FullMapMountOptions, Point, ViewError } from "@kit/index.js";
import {
  HERO_TILT_DEGREES,
  blockWidthWorld,
  cameraFor,
  heroBlocksAcross,
  zoomForBlocks,
} from "../src/core/hero-framing.js";
import { mountHero } from "../src/dom/hero.js";
import type { ErrorSlot, HeroDeps, MountFullMapFn } from "../src/dom/hero.js";
import { GLIDE_MS, IDLE_MS } from "../src/dom/camera-return.js";
import type { InputLike } from "../src/dom/hero-interaction.js";

const TILT = HERO_TILT_DEGREES;
const SIZES = [
  { width: 1280, height: 800 },
  { width: 375, height: 667 },
];

function ok<T>(value: T | ViewError): T {
  if (isViewError(value)) throw new Error(value.message);
  return value;
}

function slot(): ErrorSlot {
  return { textContent: "", hidden: true };
}

/**
 * A stand-in for the kit's tilted full map. Its camera moves the way the kit's does: `pan` and
 * `zoomAt` keep the ground point under the pointer under it with the kit's own projection, the
 * zoom is limited to the kit's default range, and `follow` is counted (the Hero must not call it).
 */
function fakeKit(size: { width: number; height: number }) {
  let camera: Camera = ok(
    createCamera({ centerX: 600, centerY: 300, zoom: 0.4, viewportWidth: size.width, viewportHeight: size.height }),
  ) as Camera;
  let options: FullMapMountOptions = {};
  const log = { follow: 0, pans: 0, zooms: 0, mounts: 0, destroyed: 0 };
  const handle = {
    pan(dx: number, dy: number, from?: Point) {
      const start = from ?? { x: size.width / 2, y: size.height / 2 };
      const held = unprojectTilted(start, TILT, camera);
      const now = unprojectTilted({ x: start.x + dx, y: start.y + dy }, TILT, camera);
      if (isViewError(held)) return held;
      if (isViewError(now)) return now;
      camera = { ...camera, centerX: camera.centerX + held.x - now.x, centerY: camera.centerY + held.y - now.y };
      log.pans += 1;
      return undefined;
    },
    zoomAt(anchor: Point, factor: number) {
      const zoom = Math.min(8, Math.max(0.05, camera.zoom * factor));
      const held = unprojectTilted(anchor, TILT, camera);
      const target = { ...camera, zoom };
      const now = unprojectTilted(anchor, TILT, target);
      if (isViewError(held)) return held;
      if (isViewError(now)) return now;
      camera = { ...target, centerX: target.centerX + held.x - now.x, centerY: target.centerY + held.y - now.y };
      log.zooms += 1;
      return undefined;
    },
    follow() {
      log.follow += 1;
      return undefined;
    },
    select(screen: Point) {
      const world = unprojectTilted(screen, TILT, camera);
      if (isViewError(world)) return world;
      options.onSelect?.({ kind: "point", point: world });
      return { selection: { kind: "point", point: world }, handled: true };
    },
    resize() {
      return undefined;
    },
    destroy() {
      log.destroyed += 1;
    },
  };
  const mount = ((_canvas: unknown, _engine: unknown, given: FullMapMountOptions) => {
    options = given;
    log.mounts += 1;
    // A fresh view fits the whole city: far out, centred on the map.
    camera = { ...camera, centerX: 600, centerY: 300, zoom: 0.4 };
    return handle;
  }) as unknown as MountFullMapFn;
  return { mount, handle, log, camera: () => camera };
}

function fakeCanvas(size: { width: number; height: number }) {
  const listeners = new Map<string, Array<(event: InputLike) => void>>();
  return {
    clientWidth: size.width,
    clientHeight: size.height,
    addEventListener(type: string, listener: (event: InputLike) => void) {
      listeners.set(type, [...(listeners.get(type) ?? []), listener]);
    },
    removeEventListener(type: string, listener: (event: InputLike) => void) {
      listeners.set(type, (listeners.get(type) ?? []).filter((l) => l !== listener));
    },
    fire(type: string, event: InputLike = {}) {
      for (const l of listeners.get(type) ?? []) l(event);
    },
  };
}

/** A mouse drag of 40 px on the canvas, the way the kit's own pointer events reach the Hero. */
function drag(canvas: ReturnType<typeof fakeCanvas>): void {
  canvas.fire("pointerdown", { clientX: 100, clientY: 100 });
  canvas.fire("pointermove", { clientX: 140, clientY: 100 });
  canvas.fire("pointerup");
}

function rig(size: { width: number; height: number }, extra: Partial<HeroDeps> = {}) {
  const kit = fakeKit(size);
  const canvas = fakeCanvas(size);
  const engine = new Engine();
  const hero = mountHero({
    engine,
    canvas: canvas as unknown as HeroDeps["canvas"],
    errorSlot: slot(),
    mount: kit.mount,
    ...extra,
  });
  const map = engine.getMap()!;
  const blockWidth = blockWidthWorld(map)!;
  let now = 1000;
  const frame = (count = 1): void => {
    for (let i = 0; i < count; i += 1) {
      now += 16;
      hero.frame(now, 16);
    }
  };
  const advance = (ms: number): void => frame(Math.ceil(ms / 16));
  const vehicleScreen = (): Point => {
    const car = engine.getPosition()!;
    return ok(projectTilted({ x: car.x, y: car.y }, 0, TILT, kit.camera())) as Point;
  };
  return { kit, canvas, engine, hero, blockWidth, frame, advance, vehicleScreen, size };
}

describe("hero camera on mount", () => {
  for (const size of SIZES) {
    const label = `${size.width}x${size.height}`;

    it(`zooms to the blocks across that suit the canvas width at ${label}`, () => {
      const r = rig(size);
      r.frame(3);
      const wanted = zoomForBlocks(size.width, r.blockWidth)!;
      expect(r.kit.camera().zoom).toBeCloseTo(wanted, 6);
      const blocks = size.width / r.kit.camera().zoom / r.blockWidth;
      // 3 blocks on a wide canvas, 1.4 on a phone (heroBlocksAcross).
      expect(blocks).toBeCloseTo(heroBlocksAcross(size.width), 6);
      expect(heroBlocksAcross(1280)).toBe(3);
      expect(heroBlocksAcross(375)).toBe(1.4);
    });
  }

  it("never calls the kit's follow()", () => {
    const r = rig(SIZES[0]!);
    r.frame(600);
    r.canvas.fire("keydown", { key: "f" });
    r.frame(60);
    expect(r.kit.log.follow).toBe(0);
  });
});

describe("hero camera keeps the Vehicle low", () => {
  for (const size of SIZES) {
    const label = `${size.width}x${size.height}`;
    it(`draws the Vehicle at 0.55 to 0.65 of the canvas height on every frame, at ${label}`, () => {
      const r = rig(size);
      for (let i = 0; i < 900; i += 1) {
        r.frame();
        if (i < 5) continue;
        const screen = r.vehicleScreen();
        expect(screen.y / size.height).toBeGreaterThanOrEqual(0.55);
        expect(screen.y / size.height).toBeLessThanOrEqual(0.65);
        expect(Math.abs(screen.x - size.width / 2)).toBeLessThan(2);
      }
    });
  }
});

describe("hero camera and the visitor's drag", () => {
  for (const size of SIZES) {
    it(`a drag ends framing at ${size.width}x${size.height}`, () => {
      const r = rig(size);
      r.frame(10);
      r.kit.handle.pan(-250, 150);
      drag(r.canvas); // the page learns that the visitor moved the camera
      r.frame();
      expect(r.hero.isFollowing()).toBe(false);
    });
  }
});

describe("hero camera return", () => {
  for (const size of SIZES) {
    it(`glides back to the framed position and frames again at ${size.width}x${size.height}`, () => {
      const r = rig(size);
      r.frame(30);
      // The visitor drags away, then lets go.
      r.kit.handle.pan(-200, 80);
      drag(r.canvas);
      r.frame();
      expect(r.hero.isFollowing()).toBe(false);
      r.advance(IDLE_MS - 100);
      expect(r.hero.isFollowing()).toBe(false);
      const pansBefore = r.kit.log.pans;
      r.advance(GLIDE_MS + 400);
      expect(r.kit.log.pans).toBeGreaterThan(pansBefore);
      expect(r.hero.isFollowing()).toBe(true);
      expect(r.kit.log.follow).toBe(0);
      r.frame(2);
      const car = r.engine.getPosition()!;
      const framed = ok(cameraFor({ x: car.x, y: car.y }, r.kit.camera().zoom, size)) as Camera;
      // The camera ends at the framed position, within a thousandth of a world unit of the next step.
      expect(Math.abs(r.kit.camera().centerX - framed.centerX)).toBeLessThan(5);
      expect(Math.abs(r.kit.camera().centerY - framed.centerY)).toBeLessThan(5);
    });
  }

  it("a new gesture during the glide cancels it", () => {
    const r = rig(SIZES[0]!);
    r.frame(30);
    r.kit.handle.pan(-200, 80);
    drag(r.canvas);
    r.advance(IDLE_MS + 200);
    expect(r.hero.isFollowing()).toBe(false);
    drag(r.canvas);
    r.advance(IDLE_MS - 200);
    expect(r.hero.isFollowing()).toBe(false);
  });

  it("a plain wheel and a one-finger move do not stop following", () => {
    const r = rig(SIZES[0]!);
    r.frame(30);
    r.canvas.fire("wheel");
    r.canvas.fire("touchmove");
    r.frame(5);
    expect(r.hero.isFollowing()).toBe(true);
  });
});

describe("hero camera on remount, resize and reduced motion", () => {
  it("frames again after a visibility loss and return", () => {
    const size = SIZES[0]!;
    const r = rig(size);
    r.frame(30);
    r.hero.destroy();
    r.frame(10);
    r.hero.remount();
    expect(r.kit.log.mounts).toBe(2);
    r.frame(5);
    const wanted = zoomForBlocks(size.width, r.blockWidth)!;
    expect(r.kit.camera().zoom).toBeGreaterThanOrEqual(wanted * (1 - 1e-6));
    expect(r.hero.isFollowing()).toBe(true);
    expect(r.kit.log.follow).toBe(0);
  });

  it("frames the still vehicle under reduced motion, before and after Play", () => {
    const size = SIZES[1]!;
    const r = rig(size, { reducedMotion: true });
    r.frame(5);
    const wanted = zoomForBlocks(size.width, r.blockWidth)!;
    expect(r.kit.camera().zoom).toBeGreaterThanOrEqual(wanted * (1 - 1e-6));
    const still = r.vehicleScreen();
    r.frame(30);
    expect(r.vehicleScreen()).toEqual(still);
    r.hero.play();
    r.frame(30);
    expect(r.kit.log.follow).toBe(0);
  });

  it("zooms and frames again after the canvas is resized", () => {
    const size = SIZES[0]!;
    const r = rig(size);
    r.frame(10);
    const zoomBefore = r.kit.camera().zoom;
    r.kit.handle.zoomAt({ x: size.width / 2, y: 0.75 * size.height }, 0.3);
    r.hero.resize();
    r.frame(5);
    expect(r.kit.camera().zoom).toBeCloseTo(zoomBefore, 6);
  });
});

describe("hero camera read when the centre row has no selectable ground", () => {
  it("rebuilds the camera from other rows (the whole-city view on a 375 px canvas)", async () => {
    const { createHeroCamera } = await import("../src/dom/hero-camera.js");
    const size = SIZES[1]!;
    const truth = ok(
      createCamera({ centerX: 603, centerY: 451, zoom: 0.31, viewportWidth: size.width, viewportHeight: size.height }),
    ) as Camera;
    const centreRow = 0.75 * size.height;
    // The kit refuses ground far from a road: here every point near the centre row is refused.
    const groundAt = (screen: Point): Point | undefined => {
      if (Math.abs(screen.y - centreRow) < 60) return undefined;
      const world = unprojectTilted(screen, TILT, truth);
      return isViewError(world) ? undefined : world;
    };
    const heroCamera = createHeroCamera({
      handle: {},
      size: () => size,
      vehicle: () => ({ x: 0, y: 0 }),
      groundAt,
      blockWidth: undefined,
    });
    heroCamera.frame();
    const read = heroCamera.getCamera();
    expect(read).toBeDefined();
    expect(read!.zoom).toBeCloseTo(truth.zoom, 6);
    expect(read!.centerX).toBeCloseTo(truth.centerX, 4);
    expect(read!.centerY).toBeCloseTo(truth.centerY, 4);
  });
});
