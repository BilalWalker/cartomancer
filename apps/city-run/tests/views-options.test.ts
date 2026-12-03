import { describe, expect, it, vi } from "vitest";

import { palette } from "../src/palette.js";
import { BLOCK_DETAIL, TILT_ANGLE_DEGREES, Views } from "../src/views.js";

function mountAll(images?: Record<string, unknown>) {
  const calls: Record<"tilted" | "mini" | "full", Record<string, unknown>> = {
    tilted: {},
    mini: {},
    full: {},
  };
  const make = (name: "tilted" | "mini" | "full") =>
    vi.fn((_c: unknown, _e: unknown, options: Record<string, unknown>) => {
      calls[name] = options;
      return { resize: vi.fn(), destroy: vi.fn() };
    });
  const views = new Views({
    engine: { getMap: () => undefined, getPosition: () => undefined } as never,
    mountTiltedView: make("tilted") as never,
    mountMinimap: make("mini") as never,
    mountFullMap: make("full") as never,
    hud: { showNotice: vi.fn(), showError: vi.fn() },
    canvases: { main: {} as HTMLCanvasElement, mini: {} as HTMLCanvasElement },
    onSelect: vi.fn(),
    liveRegion: {} as HTMLElement,
    ...(images === undefined ? {} : { images: images as never }),
  });
  views.mountStatic();
  views.openFullMap({} as HTMLCanvasElement);
  return calls;
}

describe("view options", () => {
  const all = { windows: true, roofRim: true, shadow: true, shading: true, facades: true };

  it("turns every block detail on for the main view", () => {
    expect(mountAll().tilted.blockDetail).toEqual(all);
    expect(BLOCK_DETAIL).toEqual(all);
  });

  it("draws the full map overlay tilted with every block detail", () => {
    const full = mountAll().full;
    expect(full.tilted).toBe(true);
    expect(full.tiltAngleDegrees).toBe(TILT_ANGLE_DEGREES);
    expect(full.blockDetail).toEqual(all);
  });

  it("keeps the minimap flat, with no tilt and no block detail", () => {
    const mini = mountAll().mini;
    expect(mini.tilted).toBeUndefined();
    expect(mini.tiltAngleDegrees).toBeUndefined();
    expect(mini.blockDetail).toBeUndefined();
  });
});

describe("pictures", () => {
  it("gives the page's pictures to all three views", () => {
    const images = { "city-ground": { image: {}, width: 3200, height: 2400 } };
    const calls = mountAll(images);
    expect(calls.tilted.images).toBe(images);
    expect(calls.mini.images).toBe(images);
    expect(calls.full.images).toBe(images);
  });

  it("draws pictures unsmoothed in all three views, with or without pictures", () => {
    for (const calls of [mountAll(), mountAll({})]) {
      expect(calls.tilted.smoothPictures).toBe(false);
      expect(calls.mini.smoothPictures).toBe(false);
      expect(calls.full.smoothPictures).toBe(false);
    }
  });

  it("passes no images option when the page has none", () => {
    const calls = mountAll();
    expect("images" in calls.tilted).toBe(false);
    expect("images" in calls.mini).toBe(false);
    expect("images" in calls.full).toBe(false);
  });
});

describe("palette keys for the new look", () => {
  it("holds the three block detail colours", () => {
    expect(palette.colors.raisedBlockWindow).toBe("#5e3d2a");
    expect(palette.colors.raisedBlockRoofRim).toBe("#f6e3cc");
    expect(palette.colors.raisedBlockShadow).toBe("#2b1d1459");
  });

  it("keeps the route colours unchanged", () => {
    expect(palette.colors.routeLine).toBe("#0b4fb3");
    expect(palette.colors.routeLineOutline).toBe("#06285c");
  });
});
