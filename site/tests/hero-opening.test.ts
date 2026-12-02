import { describe, expect, it } from "vitest";
import { Engine, FullMap, createCamera, isViewError, projectTilted, unprojectTilted } from "@kit/index.js";
import type { Camera, FullMapMountOptions, Point, ViewError } from "@kit/index.js";
import {
  FOLLOW_BLOCKS_MAX,
  FOLLOW_BLOCKS_MIN,
  HERO_ROW_MAX,
  HERO_ROW_MIN,
  HERO_TILT_DEGREES,
  blockWidthWorld,
  fitCameraFor,
} from "../src/core/hero-framing.js";
import { HERO_MAP_TEXT, mountHero } from "../src/dom/hero.js";
import type { ErrorSlot, HeroDeps, MountFullMapFn } from "../src/dom/hero.js";
import { loadCity } from "../../apps/city-run/src/load-city.js";
import { HERO_VIEW_OPTIONS } from "../../apps/city-run/src/views.js";

// The Opening_Frame (Requirements 1.13, 1.14) with a fake kit view that records its camera at
// every draw. A fresh view fits the whole city, as the kit's does.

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

interface Draw {
  camera: Camera;
  /** The Framed_Gate when the view drew. */
  framed: string | undefined;
}

function rig(size: { width: number; height: number }, over: Partial<HeroDeps> = {}, ground = true) {
  let camera: Camera = ok(
    createCamera({ centerX: 600, centerY: 300, zoom: 0.4, viewportWidth: size.width, viewportHeight: size.height }),
  );
  let options: FullMapMountOptions = {};
  /** False: `select` finds no ground (the whole-city view of a narrow canvas). */
  const state = { ground, attributeAtMount: [] as Array<string | undefined> };
  const attributes = new Map<string, string>();
  const canvas = {
    clientWidth: size.width,
    clientHeight: size.height,
    setAttribute: (name: string, value: string) => attributes.set(name, value),
    addEventListener() {},
    removeEventListener() {},
  };
  const handle = {
    pan(dx: number, dy: number, from?: Point) {
      const start = from ?? { x: size.width / 2, y: size.height / 2 };
      const held = unprojectTilted(start, TILT, camera);
      const now = unprojectTilted({ x: start.x + dx, y: start.y + dy }, TILT, camera);
      if (isViewError(held)) return held;
      if (isViewError(now)) return now;
      camera = { ...camera, centerX: camera.centerX + held.x - now.x, centerY: camera.centerY + held.y - now.y };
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
      return undefined;
    },
    select(screen: Point) {
      if (!state.ground) return undefined;
      const world = unprojectTilted(screen, TILT, camera);
      if (isViewError(world)) return world;
      options.onSelect?.({ kind: "point", point: world });
      return { selection: { kind: "point", point: world }, handled: true };
    },
    resize: () => undefined,
    destroy: () => undefined,
  };
  const mount = ((_canvas: unknown, _engine: unknown, given: FullMapMountOptions) => {
    options = given;
    state.attributeAtMount.push(attributes.get("data-framed"));
    // A fresh view fits the whole city: the camera is the kit's own for this map and size.
    const fitted = ok(
      FullMap.create(engine.getMap()!, { ...HERO_VIEW_OPTIONS, tilted: true, width: size.width, height: size.height }),
    );
    camera = fitted.getCamera();
    return handle;
  }) as unknown as MountFullMapFn;
  const engine = new Engine();
  const hero = mountHero({
    engine,
    canvas: canvas as unknown as HeroDeps["canvas"],
    errorSlot: slot(),
    mount,
    ...over,
  });
  const blockWidth = blockWidthWorld(engine.getMap()!)!;
  /** What the kit's next animation frame would draw, and the gate at that moment. */
  const draw = (): Draw => ({ camera, framed: attributes.get("data-framed") });
  const row = (): number => {
    const car = engine.getPosition()!;
    return ok(projectTilted({ x: car.x, y: car.y }, 0, TILT, camera)).y / size.height;
  };
  const blocks = (): number => size.width / (camera.zoom * blockWidth);
  let now = 1000;
  const frame = (count = 1): void => {
    for (let i = 0; i < count; i += 1) {
      now += 16;
      hero.frame(now, 16);
    }
  };
  return { hero, engine, state, draw, row, blocks, frame, gate: () => attributes.get("data-framed") };
}

function expectOpening(r: ReturnType<typeof rig>): void {
  expect(r.gate()).toBe("true");
  expect(r.blocks()).toBeGreaterThanOrEqual(FOLLOW_BLOCKS_MIN);
  expect(r.blocks()).toBeLessThanOrEqual(FOLLOW_BLOCKS_MAX);
  expect(r.row()).toBeGreaterThanOrEqual(HERO_ROW_MIN);
  expect(r.row()).toBeLessThanOrEqual(HERO_ROW_MAX);
}

describe("Opening_Frame", () => {
  for (const size of SIZES) {
    const label = `${size.width}x${size.height}`;

    it(`the first draw, before any hero frame, is at the Follow_Range on the row at ${label}`, () => {
      const r = rig(size);
      expect(r.state.attributeAtMount).toEqual(["false"]);
      expect(r.draw().framed).toBe("true");
      expectOpening(r);
    });

    it(`the first draw after destroy() and remount() is at the Follow_Range on the row at ${label}`, () => {
      const r = rig(size);
      r.frame(5);
      r.hero.destroy();
      expect(r.gate()).toBe("false");
      r.hero.remount();
      expect(r.state.attributeAtMount).toEqual(["false", "false"]);
      expect(r.draw().framed).toBe("true");
      expectOpening(r);
    });

    it(`the still frame of reduced motion opens the same way, with the vehicle on the depot, at ${label}`, () => {
      const r = rig(size, { reducedMotion: true });
      expect(r.hero.isStill()).toBe(true);
      expect(r.draw().framed).toBe("true");
      expectOpening(r);
      r.frame(30);
      expectOpening(r);
    });
  }

  it("keeps the gate false while the view finds no ground, and opens it once the read-back succeeds", () => {
    const r = rig(SIZES[1]!);
    r.hero.destroy();
    r.state.ground = false;
    r.hero.remount();
    expect(r.gate()).toBe("false");
    r.frame(20);
    expect(r.gate()).toBe("false");
    r.state.ground = true;
    // The gate opens on a read-back, never before one: within two frames of the view finding
    // ground. (While it found none, the Hero moved it with the fall-back camera, which is the
    // kit's own fit to within 2%, so the first read-back may already show the framing.)
    r.frame(2);
    expectOpening(r);
  });

  it("closes the gate on a resize and opens it again once the view is framed", () => {
    for (const size of SIZES) {
      const r = rig(size);
      r.frame(3);
      expectOpening(r);
      // The kit fits the whole map again on a resize; nothing unframed may be shown meanwhile.
      r.hero.resize();
      expect(r.gate()).toBe("false");
      r.frame(3);
      expectOpening(r);
    }
  });

  it("keeps the gate false from the first mount while the view finds no ground", () => {
    const r = rig(SIZES[1]!, {}, false);
    expect(r.draw().framed).toBe("false");
    r.frame(20);
    expect(r.gate()).toBe("false");
    r.state.ground = true;
    r.frame(2);
    expectOpening(r);
  });

  it("sets the gate to false in destroy() and leaves it false until a mount reads the view back", () => {
    const r = rig(SIZES[0]!);
    r.hero.destroy();
    r.frame(10);
    expect(r.gate()).toBe("false");
  });
});

describe("fall-back camera", () => {
  // The reference is the kit's own opening camera, taken from the kit's Full_Map view built
  // with the Hero's options on the same map and canvas size, so it holds for whatever city
  // the map file describes. The fall-back works from the map bounds instead of the kit's
  // spatial index, so it is checked to within 2% of the zoom and 1% of the centre, not for
  // equality.
  for (const size of SIZES) {
    it(`is close to the kit's opening camera at ${size.width}x${size.height}`, () => {
      const engine = new Engine();
      expect(loadCity(engine, HERO_MAP_TEXT).ok).toBe(true);
      const map = engine.getMap()!;
      const view = ok(FullMap.create(map, { ...HERO_VIEW_OPTIONS, tilted: true, width: size.width, height: size.height }));
      const kit = view.getCamera();
      const camera = fitCameraFor(map, size)!;
      expect(Math.abs(camera.centerX / kit.centerX - 1)).toBeLessThan(0.01);
      expect(Math.abs(camera.zoom / kit.zoom - 1)).toBeLessThan(0.02);
      expect(Math.abs(camera.centerY / kit.centerY - 1)).toBeLessThan(0.01);
    });
  }

  it("is undefined for a canvas without size", () => {
    const engine = new Engine();
    loadCity(engine, HERO_MAP_TEXT);
    expect(fitCameraFor(engine.getMap()!, { width: 0, height: 667 })).toBeUndefined();
  });
});
