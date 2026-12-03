import { describe, expect, it, vi } from "vitest";

import { buildPlan } from "../src/maps/build-plan.js";
import { harbourPlan } from "../src/maps/harbour-plan.js";
import { BLOCK_DETAIL, Views, type BlockDetail } from "../src/views.js";

function mounted(blockDetail?: BlockDetail) {
  const calls: Record<"tilted" | "mini" | "full", Record<string, unknown>> = { tilted: {}, mini: {}, full: {} };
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
    ...(blockDetail === undefined ? {} : { blockDetail }),
  });
  views.mountStatic();
  views.openFullMap({} as HTMLCanvasElement);
  return calls;
}

describe("a map's own building detail", () => {
  it("is City Run's usual detail when the map gives none", () => {
    const calls = mounted();
    expect(calls.tilted.blockDetail).toEqual(BLOCK_DETAIL);
    expect(calls.full.blockDetail).toEqual(BLOCK_DETAIL);
  });

  it("goes to the driving view and the full map, as a copy", () => {
    const detail = { windows: false, roofRim: true, shadow: true };
    const calls = mounted(detail);
    expect(calls.tilted.blockDetail).toEqual(detail);
    expect(calls.full.blockDetail).toEqual(detail);
    expect(calls.tilted.blockDetail).not.toBe(detail);
    expect(calls.mini.blockDetail).toBeUndefined();
  });
});

describe("Harbour city's look", () => {
  it("draws its many buildings flat (no window marks, rim or outline, with shadows), its walls lit by the sun, pitched roofs on its houses, its roads as exact shapes, and facades, standing trees and hills on the graphics card", () => {
    expect(harbourPlan.blockDetail).toEqual({ windows: false, roofRim: false, shadow: true, outline: false, roadShapes: true, shading: true, roofs: true, facades: true, trees: true, hills: true });
    // A flat look needs a roof and walls that differ.
    expect(harbourPlan.palette.colors.raisedBlockTop).not.toBe(harbourPlan.palette.colors.raisedBlockSide);
  });

  it("has a shore line, an outer shelf, wide beaches and a highway casing among its ground areas", () => {
    const ground = harbourPlan.palette.ground;
    const areas = buildPlan(harbourPlan).layout.groundAreas ?? [];
    for (const key of ["shoreLine", "shelf", "shallows", "casing", "sand"]) {
      expect(areas.some((g) => g.color === ground[key]), key).toBe(true);
    }
    expect(areas.filter((g) => g.id.startsWith("beach-"))).toHaveLength(harbourPlan.beaches?.length ?? 0);
    expect(harbourPlan.beaches?.length).toBeGreaterThanOrEqual(3);
    expect(harbourPlan.palette.colors.ground).toBe(ground.sea);
  });
});
