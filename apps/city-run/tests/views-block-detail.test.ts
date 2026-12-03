import { describe, expect, it, vi } from "vitest";

import { planFiles } from "../src/maps/plan-files.js";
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
  it("leaves the window marks off its many buildings and keeps rim and shadow", () => {
    expect(harbourPlan.blockDetail).toEqual({ windows: false, roofRim: true, shadow: true });
  });

  it("draws a shore line, an outer shelf, wide beaches and a highway casing in its ground picture", () => {
    const ground = harbourPlan.palette.ground;
    const svg = planFiles(harbourPlan).groundSvg;
    for (const key of ["shoreLine", "shelf", "casing", "sand"]) {
      expect(svg, key).toContain(`"${ground[key]}"`);
    }
    expect(harbourPlan.beaches?.length).toBeGreaterThanOrEqual(3);
    expect(harbourPlan.palette.colors.ground).toBe(ground.sea);
  });
});
