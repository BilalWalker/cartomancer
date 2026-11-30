import { describe, expect, it, vi } from "vitest";

import { TILT_ANGLE_DEGREES, Views } from "../src/views.js";
import { viewError, viewNotice } from "../src/voice.js";

interface Call {
  options: Record<string, unknown>;
}

function setup(failing: string[] = []) {
  const handles: Record<string, { resize: ReturnType<typeof vi.fn>; destroy: ReturnType<typeof vi.fn> }[]> = {
    tilted: [],
    mini: [],
    full: [],
  };
  const calls: Record<string, Call[]> = { tilted: [], mini: [], full: [] };
  const make = (name: string) =>
    vi.fn((_canvas: unknown, _engine: unknown, options: Record<string, unknown>) => {
      calls[name]!.push({ options });
      if (failing.includes(name)) return { message: `${name} failed` };
      const handle = { resize: vi.fn(), destroy: vi.fn() };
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
    engine: {} as never,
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

const overlay = {} as HTMLCanvasElement;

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

  it("forwards notice messages to the HUD", () => {
    const s = setup();
    s.views.mountStatic();
    (s.calls.tilted[0]!.options.onNotice as (n: { message: string }) => void)({ message: "hello" });
    expect(s.hud.showNotice).toHaveBeenCalledWith(viewNotice("hello"));
    expect(viewNotice("hello")).toContain("hello");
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
