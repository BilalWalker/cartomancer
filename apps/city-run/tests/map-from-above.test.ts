// The full map from straight above: the choice in the overlay (a button and
// the key V), and what the views mount for it.

import { describe, expect, it, vi } from "vitest";

import { MAP_CAMERA_IDS, bindMapCamera, type MapCameraTarget } from "../src/ui/map-camera.js";
import { Views } from "../src/views.js";

class Target implements MapCameraTarget {
  readonly listeners = new Map<string, Set<(event: never) => void>>();
  addEventListener(type: string, listener: (event: never) => void): void {
    this.listeners.set(type, (this.listeners.get(type) ?? new Set()).add(listener));
  }
  removeEventListener(type: string, listener: (event: never) => void): void {
    this.listeners.get(type)?.delete(listener);
  }
  fire(type: string, event: object = {}): void {
    for (const listener of this.listeners.get(type) ?? []) listener(event as never);
  }
}

describe("the from-above choice in the overlay", () => {
  function rig(open: boolean, withFlat = true) {
    const button = new Target();
    const win = new Target();
    let asked = 0;
    bindMapCamera({
      find: (id) => (id === MAP_CAMERA_IDS.flat ? button : undefined),
      win,
      canvas: new Target(),
      isOpen: () => open,
      turn: () => undefined,
      tilt: () => undefined,
      ...(withFlat ? { flat: () => void (asked += 1) } : {}),
    });
    return { button, win, asked: () => asked };
  }

  it("asks once for a press of the button and once for the key V, while the overlay is open", () => {
    const r = rig(true);
    r.button.fire("click");
    expect(r.asked()).toBe(1);
    let prevented = 0;
    r.win.fire("keydown", { code: "KeyV", preventDefault: () => void (prevented += 1) });
    expect(r.asked()).toBe(2);
    expect(prevented).toBe(1);
    // The key F belongs to the whole-city choice.
    r.win.fire("keydown", { code: "KeyF" });
    expect(r.asked()).toBe(2);
  });

  it("does nothing while the overlay is closed, and nothing breaks without the choice", () => {
    const closed = rig(false);
    closed.button.fire("click");
    closed.win.fire("keydown", { code: "KeyV" });
    expect(closed.asked()).toBe(0);
    const none = rig(true, false);
    expect(() => {
      none.button.fire("click");
      none.win.fire("keydown", { code: "KeyV" });
    }).not.toThrow();
  });
});

describe("the views and the map from above", () => {
  function rig() {
    const mounted: Record<string, unknown>[] = [];
    const handles: { destroy: ReturnType<typeof vi.fn>; fit: ReturnType<typeof vi.fn>; pan: ReturnType<typeof vi.fn>; setTiltAngle: ReturnType<typeof vi.fn> }[] = [];
    const views = new Views({
      engine: { getMap: () => undefined, getPosition: () => undefined } as never,
      mountTiltedView: vi.fn(() => ({ resize: vi.fn(), destroy: vi.fn() })) as never,
      mountMinimap: vi.fn(() => ({ resize: vi.fn(), destroy: vi.fn() })) as never,
      mountFullMap: vi.fn((_c: unknown, _e: unknown, options: Record<string, unknown>) => {
        mounted.push(options);
        const handle = {
          resize: vi.fn(),
          destroy: vi.fn(),
          fit: vi.fn(() => undefined),
          pan: vi.fn(() => undefined),
          setTiltAngle: vi.fn(() => undefined),
          getView: () => ({ tiltAngleDegrees: 40 }),
        };
        handles.push(handle);
        return handle;
      }) as never,
      hud: { showNotice: vi.fn(), showError: vi.fn() },
      canvases: { main: {} as HTMLCanvasElement, mini: {} as HTMLCanvasElement },
      onSelect: vi.fn(),
      liveRegion: {} as HTMLElement,
    });
    views.mountStatic();
    return { views, mounted, handles };
  }
  const canvas = { getBoundingClientRect: () => ({ width: 800, height: 600 }) } as unknown as HTMLCanvasElement;

  it("opens tilted, and mounts the open map again flat with shadows, and tilted again", () => {
    const r = rig();
    r.views.openFullMap(canvas);
    expect(r.mounted[0]).toMatchObject({ tilted: true, flatShadows: false });
    expect(r.views.toggleFullMapFlat()).toBe(true);
    expect(r.views.isFullMapFlat()).toBe(true);
    expect(r.handles[0]!.destroy).toHaveBeenCalledTimes(1);
    expect(r.mounted[1]).toMatchObject({ tilted: false, flatShadows: true });
    expect(r.views.isFullMapOpen()).toBe(true);
    expect(r.views.toggleFullMapFlat()).toBe(false);
    expect(r.mounted[2]).toMatchObject({ tilted: true, flatShadows: false });
    expect(r.handles[1]!.destroy).toHaveBeenCalledTimes(1);
  });

  it("keeps the choice for the next opening, keeps showing the whole city, and does not tilt a flat map", () => {
    const r = rig();
    // Chosen while the overlay is closed: nothing is mounted, the next opening is flat.
    expect(r.views.toggleFullMapFlat()).toBe(true);
    expect(r.mounted).toHaveLength(0);
    r.views.openFullMap(canvas);
    expect(r.mounted[0]).toMatchObject({ tilted: false, flatShadows: true });
    r.views.tiltFullMap(5);
    expect(r.handles[0]!.setTiltAngle).not.toHaveBeenCalled();
    // The whole city is shown; after the change it is fitted again on the new map.
    r.views.showWholeCity();
    r.views.toggleFullMapFlat();
    expect(r.handles[1]!.fit).toHaveBeenCalled();
    expect(r.handles[1]!.pan).toHaveBeenCalledWith(0, 0);
    r.views.tiltFullMap(5);
    expect(r.handles[1]!.setTiltAngle).toHaveBeenCalledTimes(1);
  });
});
