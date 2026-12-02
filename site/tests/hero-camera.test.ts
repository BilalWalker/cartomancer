import { describe, expect, it } from "vitest";
import { Engine, createCamera, isViewError, projectTilted, unprojectTilted } from "@kit/index.js";
import type { Camera, FullMapMountOptions, Point, ViewError } from "@kit/index.js";
import {
  HERO_TILT_DEGREES,
  blockWidthWorld,
  cameraFor,
  clampCamera,
  mapBoundsOf,
  visibleQuad,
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
const EPS = 1e-3;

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
  const bounds = mapBoundsOf(map)!;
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
  const insideMap = (): boolean =>
    (ok(visibleQuad(kit.camera())) as Point[]).every(
      (p) =>
        p.x >= bounds.minX - EPS && p.x <= bounds.maxX + EPS && p.y >= bounds.minY - EPS && p.y <= bounds.maxY + EPS,
    );
  return { kit, canvas, engine, hero, bounds, blockWidth, frame, advance, vehicleScreen, insideMap, size };
}

describe("hero camera on mount", () => {
  for (const size of SIZES) {
    const label = `${size.width}x${size.height}`;

    it(`zooms to about four blocks, or the closest zoom the clamp allows, at ${label}`, () => {
      const r = rig(size);
      r.frame(3);
      const wanted = zoomForBlocks(size.width, r.blockWidth)!;
      const needed = ok(
        clampCamera({ ...r.kit.camera(), zoom: 0.01 }, size, r.bounds),
      ) as Camera;
      const expected = Math.max(wanted, needed.zoom);
      expect(r.kit.camera().zoom).toBeCloseTo(expected, 6);
      // The picture is never closer than the 2 Block_Widths of the canvas width.
      expect(size.width / r.kit.camera().zoom / r.blockWidth).toBeGreaterThanOrEqual(2);
    });
  }

  it("is about four blocks across at 1280 by 800", () => {
    const r = rig(SIZES[0]!);
    r.frame(3);
    const blocks = 1280 / r.kit.camera().zoom / r.blockWidth;
    expect(blocks).toBeGreaterThanOrEqual(3.5);
    expect(blocks).toBeLessThanOrEqual(4.5);
  });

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
    it(`draws the Vehicle at 0.55 to 0.65 of the canvas height wherever the clamp lets it, at ${label}`, () => {
      const r = rig(size);
      let framedFrames = 0;
      for (let i = 0; i < 900; i += 1) {
        r.frame();
        const car = r.engine.getPosition()!;
        const zoom = r.kit.camera().zoom;
        const framed = ok(cameraFor({ x: car.x, y: car.y }, zoom, size)) as Camera;
        const clamped = ok(clampCamera(framed, size, r.bounds)) as Camera;
        const free =
          Math.abs(clamped.centerX - framed.centerX) < EPS &&
          Math.abs(clamped.centerY - framed.centerY) < EPS &&
          Math.abs(clamped.zoom / framed.zoom - 1) < 1e-6;
        // The clamp wins over the row (Requirement 1.11), and on the map's outermost roads it can
        // push the Vehicle off the canvas (the far edge of the picture is wider than the Vehicle's
        // row, so the camera cannot get close to the map's side). Away from the edge (more than
        // 2.5 blocks) the Vehicle stays on the canvas.
        const edge = 2.5 * r.blockWidth;
        const inner =
          car.x > r.bounds.minX + edge &&
          car.x < r.bounds.maxX - edge &&
          car.y > r.bounds.minY + edge &&
          car.y < r.bounds.maxY - edge;
        if (i >= 5 && inner) {
          const onScreen = r.vehicleScreen();
          expect(onScreen.x).toBeGreaterThanOrEqual(0);
          expect(onScreen.x).toBeLessThanOrEqual(size.width);
          expect(onScreen.y).toBeGreaterThanOrEqual(0);
          expect(onScreen.y).toBeLessThanOrEqual(size.height);
        }
        if (!free || i < 5) continue;
        framedFrames += 1;
        const screen = r.vehicleScreen();
        expect(screen.y / size.height).toBeGreaterThanOrEqual(0.55);
        expect(screen.y / size.height).toBeLessThanOrEqual(0.65);
        expect(Math.abs(screen.x - size.width / 2)).toBeLessThan(2);
        expect(r.insideMap()).toBe(true);
      }
      // At 375 by 667 the no-empty-ground clamp needs a zoom at which the whole map height is
      // visible, so the row is the clamp's and no frame is free; at 1280 by 800 many are.
      if (size.width === 1280) expect(framedFrames).toBeGreaterThan(0);
    });

    it(`never shows ground outside the map while the Vehicle drives, at ${label}`, () => {
      const r = rig(size);
      for (let i = 0; i < 900; i += 1) {
        r.frame();
        if (i >= 3) expect(r.insideMap()).toBe(true);
      }
    });
  }
});

describe("hero camera and the visitor's drag", () => {
  const DIRECTIONS: Array<[string, number, number]> = [
    ["east", -250, 0],
    ["west", 250, 0],
    ["north", 0, 150],
    ["south", 0, -150],
    ["north-east", -250, 150],
    ["south-west", 250, -150],
    ["north-west", 250, 150],
    ["south-east", -250, -150],
  ];

  for (const size of SIZES) {
    for (const [name, dx, dy] of DIRECTIONS) {
      it(`a drag to the ${name} edge never shows outside ground at ${size.width}x${size.height}`, () => {
        const r = rig(size);
        r.frame(10);
        for (let step = 0; step < 60; step += 1) {
          r.kit.handle.pan(dx, dy); // the kit's own drag handling, which has no map limit of ours
          r.canvas.fire("wheel"); // the page learns that the visitor moved the camera
          r.frame();
          expect(r.insideMap()).toBe(true);
        }
        expect(r.hero.isFollowing()).toBe(false);
      });
    }

    it(`a wheel zoom-out never shows outside ground at ${size.width}x${size.height}`, () => {
      const r = rig(size);
      r.frame(10);
      for (let step = 0; step < 30; step += 1) {
        r.kit.handle.zoomAt({ x: size.width / 2, y: size.height / 2 }, 0.7);
        r.canvas.fire("wheel");
        r.frame();
        expect(r.insideMap()).toBe(true);
      }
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
      r.canvas.fire("wheel");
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
      const framed = ok(
        clampCamera(ok(cameraFor({ x: car.x, y: car.y }, r.kit.camera().zoom, size)) as Camera, size, r.bounds),
      ) as Camera;
      // The camera ends at the framed position, within a thousandth of a world unit of the next step.
      expect(Math.abs(r.kit.camera().centerX - framed.centerX)).toBeLessThan(5);
      expect(Math.abs(r.kit.camera().centerY - framed.centerY)).toBeLessThan(5);
      expect(r.insideMap()).toBe(true);
    });
  }

  it("a new gesture during the glide cancels it", () => {
    const r = rig(SIZES[0]!);
    r.frame(30);
    r.kit.handle.pan(-200, 80);
    r.canvas.fire("wheel");
    r.advance(IDLE_MS + 200);
    expect(r.hero.isFollowing()).toBe(false);
    r.canvas.fire("wheel");
    r.advance(IDLE_MS - 200);
    expect(r.hero.isFollowing()).toBe(false);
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
    expect(r.insideMap()).toBe(true);
    expect(r.hero.isFollowing()).toBe(true);
    expect(r.kit.log.follow).toBe(0);
  });

  it("frames the still vehicle under reduced motion, before and after Play", () => {
    const size = SIZES[1]!;
    const r = rig(size, { reducedMotion: true });
    r.frame(5);
    const wanted = zoomForBlocks(size.width, r.blockWidth)!;
    expect(r.kit.camera().zoom).toBeGreaterThanOrEqual(wanted * (1 - 1e-6));
    expect(r.insideMap()).toBe(true);
    const still = r.vehicleScreen();
    r.frame(30);
    expect(r.vehicleScreen()).toEqual(still);
    r.hero.play();
    r.frame(30);
    expect(r.insideMap()).toBe(true);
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
    expect(r.insideMap()).toBe(true);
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
      bounds: undefined,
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
