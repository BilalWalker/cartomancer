import { describe, expect, it, vi } from "vitest";

import { TILT_ANGLE_DEGREES, Views } from "../src/views.js";
import { viewError, viewNotice } from "../src/voice.js";

interface Call {
  options: Record<string, unknown>;
}

interface FakeHandle {
  resize: ReturnType<typeof vi.fn>;
  destroy: ReturnType<typeof vi.fn>;
  zoomAt: ReturnType<typeof vi.fn>;
  follow: ReturnType<typeof vi.fn>;
  fit: ReturnType<typeof vi.fn>;
  pan: ReturnType<typeof vi.fn>;
}

const MAP = {
  roads: [{ id: "r", fromNodeId: "a", toNodeId: "b", width: 10, kind: "main" }],
  nodes: [
    { id: "a", x: 0, y: 0 },
    { id: "b", x: 2000, y: 1000 },
  ],
  places: [{ id: "p", name: "P", category: "c", x: 500, y: 500 }],
  props: [{ id: "q", kind: "k", x: 100, y: 100, width: 40, height: 30, rotationDegrees: 0 }],
  blockedAreas: [
    {
      id: "z",
      kind: "water",
      polygon: [
        { x: -50, y: -20 },
        { x: 10, y: -20 },
        { x: 10, y: 30 },
      ],
    },
  ],
};

function setup(failing: string[] = []) {
  const handles: Record<string, FakeHandle[]> = {
    tilted: [],
    mini: [],
    full: [],
  };
  const calls: Record<string, Call[]> = { tilted: [], mini: [], full: [] };
  const make = (name: string) =>
    vi.fn((_canvas: unknown, _engine: unknown, options: Record<string, unknown>) => {
      calls[name]!.push({ options });
      if (failing.includes(name)) return { message: `${name} failed` };
      const handle = {
        resize: vi.fn(),
        destroy: vi.fn(),
        zoomAt: vi.fn(),
        follow: vi.fn(),
        fit: vi.fn(),
        pan: vi.fn(),
      };
      handles[name]!.push(handle);
      return handle;
    });
  const mountTiltedView = make("tilted");
  const mountMinimap = make("mini");
  const mountFullMap = make("full");
  const hud = { showNotice: vi.fn(), showError: vi.fn() };
  const onSelect = vi.fn();
  const liveRegion = {} as HTMLElement;
  const views = new Views({
    engine: { getMap: () => MAP, getPosition: () => ({ x: 400, y: 300, headingDegrees: 0 }) } as never,
    mountTiltedView: mountTiltedView as never,
    mountMinimap: mountMinimap as never,
    mountFullMap: mountFullMap as never,
    hud,
    canvases: { main: {} as HTMLCanvasElement, mini: {} as HTMLCanvasElement },
    onSelect,
    liveRegion,
  });
  return { views, handles, calls, hud, onSelect, liveRegion, mountTiltedView, mountMinimap, mountFullMap };
}

const overlay = { getBoundingClientRect: () => ({ width: 800, height: 600 }) } as HTMLCanvasElement;

describe("Views", () => {
  it("mounts tilted and minimap once each with the vehicle marker", () => {
    const s = setup();
    s.views.mountStatic();
    s.views.mountStatic();
    expect(s.mountTiltedView).toHaveBeenCalledTimes(1);
    expect(s.mountMinimap).toHaveBeenCalledTimes(1);
    expect(s.calls.tilted[0]!.options).toMatchObject({
      tiltAngleDegrees: TILT_ANGLE_DEGREES,
      heightFactors: { building: 1.2 },
      playerMarker: "vehicle",
    });
    expect(s.calls.mini[0]!.options).toMatchObject({ zoom: 1.5, playerMarker: "vehicle" });
  });

  it("opens and closes the full map with one mount and one destroy", () => {
    const s = setup();
    expect(s.views.openFullMap(overlay)).toBe(true);
    expect(s.views.openFullMap(overlay)).toBe(true);
    expect(s.mountFullMap).toHaveBeenCalledTimes(1);
    expect(s.views.isFullMapOpen()).toBe(true);
    const options = s.calls.full[0]!.options;
    expect(options.playerMarker).toBe("vehicle");
    expect(options.onSelect).toBe(s.onSelect);
    expect(options.liveRegion).toBe(s.liveRegion);
    expect(typeof options.onNotice).toBe("function");
    s.views.closeFullMap();
    s.views.closeFullMap();
    expect(s.handles.full[0]!.destroy).toHaveBeenCalledTimes(1);
    expect(s.views.isFullMapOpen()).toBe(false);
    expect(s.views.openFullMap(overlay)).toBe(true);
    expect(s.mountFullMap).toHaveBeenCalledTimes(2);
  });

  it("shows a tilted mount error and still mounts the minimap", () => {
    const s = setup(["tilted"]);
    s.views.mountStatic();
    expect(s.hud.showError).toHaveBeenCalledWith(viewError("tilted failed"));
    expect(s.mountMinimap).toHaveBeenCalledTimes(1);
  });

  it("leaves the full map closed when its mount fails", () => {
    const s = setup(["full"]);
    expect(s.views.openFullMap(overlay)).toBe(false);
    expect(s.hud.showError).toHaveBeenCalledWith(viewError("full failed"));
    expect(s.views.isFullMapOpen()).toBe(false);
  });

  it("resizes every live handle but not a destroyed full map", () => {
    const s = setup();
    s.views.mountStatic();
    s.views.openFullMap(overlay);
    s.views.resizeAll();
    expect(s.handles.tilted[0]!.resize).toHaveBeenCalledTimes(1);
    expect(s.handles.mini[0]!.resize).toHaveBeenCalledTimes(1);
    expect(s.handles.full[0]!.resize).toHaveBeenCalledTimes(1);
    s.views.closeFullMap();
    s.views.resizeAll();
    expect(s.handles.tilted[0]!.resize).toHaveBeenCalledTimes(2);
    expect(s.handles.full[0]!.resize).toHaveBeenCalledTimes(1);
  });

  it("shows a ViewError returned by resize", () => {
    const s = setup();
    s.views.mountStatic();
    s.handles.mini[0]!.resize.mockReturnValue({ message: "too small" });
    s.views.resizeAll();
    expect(s.hud.showError).toHaveBeenCalledWith(viewError("too small"));
  });

  it("takes the resize error away once every view takes its size again", () => {
    const s = setup();
    const clearError = vi.fn();
    (s.hud as { clearError?: unknown }).clearError = clearError;
    s.views.mountStatic();
    s.handles.mini[0]!.resize.mockReturnValue({ message: "too small" });
    s.views.resizeAll();
    expect(clearError).not.toHaveBeenCalled();
    s.views.resizeAll();
    expect(clearError).not.toHaveBeenCalled();
    s.handles.mini[0]!.resize.mockReturnValue(undefined);
    s.views.resizeAll();
    expect(clearError).toHaveBeenCalledTimes(1);
    expect(clearError).toHaveBeenCalledWith(viewError("too small"));
    s.views.resizeAll();
    expect(clearError).toHaveBeenCalledTimes(1);
  });

  it("leaves other errors alone when a resize goes well", () => {
    const s = setup();
    const clearError = vi.fn();
    (s.hud as { clearError?: unknown }).clearError = clearError;
    s.views.mountStatic();
    s.views.resizeAll();
    expect(clearError).not.toHaveBeenCalled();
  });

  it("forwards notice messages to the HUD", () => {
    const s = setup();
    s.views.mountStatic();
    (s.calls.tilted[0]!.options.onNotice as (n: { message: string }) => void)({ message: "hello" });
    expect(s.hud.showNotice).toHaveBeenCalledWith(viewNotice("hello"));
    expect(viewNotice("hello")).toContain("hello");
  });

  it("zooms in on the viewport centre and then follows when the full map opens", () => {
    const s = setup();
    s.views.openFullMap(overlay);
    const full = s.handles.full[0]!;
    expect(full.zoomAt).toHaveBeenCalledTimes(1);
    const [anchor, factor] = full.zoomAt.mock.calls[0]!;
    expect(anchor).toEqual({ x: 400, y: 300 });
    expect(factor).toBeGreaterThanOrEqual(1);
    expect(full.follow).toHaveBeenCalledTimes(1);
    expect(full.fit).toHaveBeenCalledTimes(1);
    expect(full.fit.mock.invocationCallOrder[0]!).toBeLessThan(full.zoomAt.mock.invocationCallOrder[0]!);
    expect(full.zoomAt.mock.invocationCallOrder[0]!).toBeLessThan(full.follow.mock.invocationCallOrder[0]!);
    expect(s.calls.full[0]!.options.services).toMatchObject({ createResizeObserver: expect.any(Function) });
  });

  it("puts the opening zoom back after a resize in follow mode, not in whole mode", () => {
    const s = setup();
    s.views.openFullMap(overlay);
    const full = s.handles.full[0]!;
    s.views.resizeAll();
    expect(full.resize).toHaveBeenCalledTimes(1);
    expect(full.zoomAt).toHaveBeenCalledTimes(2);
    expect(full.resize.mock.invocationCallOrder[0]!).toBeLessThan(full.zoomAt.mock.invocationCallOrder[1]!);
    s.views.showWholeCity();
    s.views.resizeAll();
    expect(full.zoomAt).toHaveBeenCalledTimes(2);
  });

  it("shows the whole city with a pan of nothing and a fit, then follows again", () => {
    const s = setup();
    s.views.openFullMap(overlay);
    const full = s.handles.full[0]!;
    s.views.showWholeCity();
    expect(full.pan).toHaveBeenCalledWith(0, 0);
    expect(full.fit).toHaveBeenCalledTimes(2);
    expect(full.pan.mock.invocationCallOrder[0]!).toBeLessThan(full.fit.mock.invocationCallOrder[1]!);
    s.views.followPlayer();
    expect(full.zoomAt).toHaveBeenCalledTimes(2);
    expect(full.follow).toHaveBeenCalledTimes(2);
  });

  it("keeps the kit's fit and shows a note when the zoom returns a ViewError", () => {
    const s = setup();
    s.views.openFullMap(overlay);
    const full = s.handles.full[0]!;
    full.zoomAt.mockReturnValue({ message: "no zoom" });
    full.follow.mockClear();
    s.views.followPlayer();
    expect(s.hud.showNotice).toHaveBeenCalledWith(viewNotice("no zoom"));
    expect(full.follow).not.toHaveBeenCalled();
    full.fit.mockReturnValue({ message: "empty" });
    full.zoomAt.mockClear();
    s.views.followPlayer();
    expect(full.zoomAt).not.toHaveBeenCalled();
    s.views.showWholeCity();
    expect(s.hud.showNotice).toHaveBeenCalledWith(viewNotice("empty"));
  });

  it("does nothing to the full map when it is closed", () => {
    const s = setup();
    s.views.followPlayer();
    s.views.showWholeCity();
    expect(s.handles.full).toHaveLength(0);
  });

  it("destroys everything", () => {
    const s = setup();
    s.views.mountStatic();
    s.views.openFullMap(overlay);
    s.views.destroyAll();
    expect(s.handles.tilted[0]!.destroy).toHaveBeenCalledTimes(1);
    expect(s.handles.mini[0]!.destroy).toHaveBeenCalledTimes(1);
    expect(s.handles.full[0]!.destroy).toHaveBeenCalledTimes(1);
    expect(s.views.isFullMapOpen()).toBe(false);
  });
});
