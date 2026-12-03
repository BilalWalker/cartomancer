import { describe, expect, it, vi } from "vitest";

import {
  DRAG_TILT_PER_PX,
  DRAG_TURN_PER_PX,
  MAP_CAMERA_IDS,
  TILT_STEP_DEGREES,
  TURN_STEP_DEGREES,
  bindMapCamera,
  type MapCameraTarget,
} from "../src/ui/map-camera.js";
import { FULL_MAP_TILT_MAX, FULL_MAP_TILT_MIN, Views } from "../src/views.js";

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
  count(): number {
    return [...this.listeners.values()].reduce((sum, set) => sum + set.size, 0);
  }
}

function rig(open = true) {
  const buttons = Object.fromEntries(Object.values(MAP_CAMERA_IDS).map((id) => [id, new Target()])) as Record<string, Target>;
  const win = new Target();
  const canvas = new Target();
  const log: string[] = [];
  const state = { open };
  const unbind = bindMapCamera({
    find: (id) => buttons[id],
    win,
    canvas,
    isOpen: () => state.open,
    turn: (degrees) => log.push(`turn ${Math.round(degrees * 100) / 100}`),
    tilt: (degrees) => log.push(`tilt ${Math.round(degrees * 100) / 100}`),
  });
  return { buttons, win, canvas, log, state, unbind };
}

describe("map camera controls", () => {
  it("turns and tilts by one step for each button", () => {
    const r = rig();
    r.buttons[MAP_CAMERA_IDS.turnLeft]!.fire("click");
    r.buttons[MAP_CAMERA_IDS.turnRight]!.fire("click");
    r.buttons[MAP_CAMERA_IDS.tiltMore]!.fire("click");
    r.buttons[MAP_CAMERA_IDS.tiltLess]!.fire("click");
    expect(r.log).toEqual([
      `turn ${-TURN_STEP_DEGREES}`,
      `turn ${TURN_STEP_DEGREES}`,
      `tilt ${TILT_STEP_DEGREES}`,
      `tilt ${-TILT_STEP_DEGREES}`,
    ]);
  });

  it("turns with Q and E and tilts with Page Up and Page Down, and takes those keys", () => {
    const r = rig();
    let prevented = 0;
    for (const code of ["KeyQ", "KeyE", "PageUp", "PageDown", "KeyM", "KeyF"]) {
      r.win.fire("keydown", { code, preventDefault: () => (prevented += 1) });
    }
    expect(r.log).toEqual([
      `turn ${-TURN_STEP_DEGREES}`,
      `turn ${TURN_STEP_DEGREES}`,
      `tilt ${TILT_STEP_DEGREES}`,
      `tilt ${-TILT_STEP_DEGREES}`,
    ]);
    expect(prevented).toBe(4);
  });

  it("turns and tilts with a right-button drag, and not with the left button", () => {
    const r = rig();
    r.canvas.fire("pointerdown", { button: 0, clientX: 100, clientY: 100 });
    r.win.fire("pointermove", { clientX: 140, clientY: 100 });
    expect(r.log).toEqual([]);
    r.canvas.fire("pointerdown", { button: 2, clientX: 100, clientY: 100 });
    r.win.fire("pointermove", { clientX: 120, clientY: 100 });
    r.win.fire("pointermove", { clientX: 120, clientY: 80 });
    expect(r.log).toEqual([`turn ${20 * DRAG_TURN_PER_PX}`, `tilt ${20 * DRAG_TILT_PER_PX}`]);
    r.win.fire("pointerup");
    r.win.fire("pointermove", { clientX: 300, clientY: 300 });
    expect(r.log).toHaveLength(2);
    let prevented = false;
    r.canvas.fire("contextmenu", { preventDefault: () => (prevented = true) });
    expect(prevented).toBe(true);
  });

  it("does nothing while the map is closed", () => {
    const r = rig(false);
    r.buttons[MAP_CAMERA_IDS.turnLeft]!.fire("click");
    r.win.fire("keydown", { code: "KeyE" });
    r.canvas.fire("pointerdown", { button: 2, clientX: 0, clientY: 0 });
    r.win.fire("pointermove", { clientX: 50, clientY: 50 });
    expect(r.log).toEqual([]);
  });

  it("removes every listener when unbound, and works with buttons or a canvas missing", () => {
    const r = rig();
    expect(r.win.count() + r.canvas.count()).toBeGreaterThan(4);
    r.unbind();
    expect(r.win.count() + r.canvas.count()).toBe(0);
    for (const button of Object.values(r.buttons)) expect(button.count()).toBe(0);
    const win = new Target();
    const unbind = bindMapCamera({ find: () => undefined, win, canvas: {}, isOpen: () => true, turn: () => {}, tilt: () => {} });
    expect(win.count()).toBeGreaterThan(0);
    unbind();
  });
});

describe("turning and tilting through the views", () => {
  function open(tiltAngleDegrees = 50) {
    const state = { rotation: 0, tilt: tiltAngleDegrees };
    const handle = {
      resize: vi.fn(),
      destroy: vi.fn(),
      fit: vi.fn(),
      zoomAt: vi.fn(),
      follow: vi.fn(),
      rotateBy: vi.fn((degrees: number) => {
        state.rotation += degrees;
        return undefined;
      }),
      setTiltAngle: vi.fn((degrees: number) => {
        state.tilt = degrees;
        return undefined;
      }),
      getView: vi.fn(() => ({ rotationDegrees: state.rotation, tiltAngleDegrees: state.tilt, zoom: 1 })),
    };
    const hud = { showNotice: vi.fn(), showError: vi.fn() };
    const plain = { resize: vi.fn(), destroy: vi.fn() };
    const views = new Views({
      engine: { getMap: () => undefined, getPosition: () => undefined } as never,
      mountTiltedView: vi.fn(() => plain) as never,
      mountMinimap: vi.fn(() => plain) as never,
      mountFullMap: vi.fn(() => handle) as never,
      hud,
      canvases: { main: {} as HTMLCanvasElement, mini: {} as HTMLCanvasElement },
      onSelect: vi.fn(),
      liveRegion: {} as HTMLElement,
    });
    return { views, handle, state, hud };
  }

  it("does nothing while the full map is closed", () => {
    const { views, handle } = open();
    views.turnFullMap(15);
    views.tiltFullMap(5);
    expect(handle.rotateBy).not.toHaveBeenCalled();
    expect(handle.setTiltAngle).not.toHaveBeenCalled();
  });

  it("turns the open map and tilts it inside the allowed range", () => {
    const { views, handle, state } = open(50);
    views.openFullMap({} as HTMLCanvasElement);
    views.turnFullMap(15);
    views.turnFullMap(-40);
    expect(state.rotation).toBe(-25);
    views.tiltFullMap(5);
    expect(state.tilt).toBe(55);
    for (let i = 0; i < 10; i += 1) views.tiltFullMap(5);
    expect(state.tilt).toBe(FULL_MAP_TILT_MAX);
    const calls = handle.setTiltAngle.mock.calls.length;
    views.tiltFullMap(5);
    expect(handle.setTiltAngle.mock.calls.length).toBe(calls);
    for (let i = 0; i < 20; i += 1) views.tiltFullMap(-5);
    expect(state.tilt).toBe(FULL_MAP_TILT_MIN);
  });

  it("shows the kit's refusal as a note", () => {
    const { views, handle, hud } = open();
    views.openFullMap({} as HTMLCanvasElement);
    handle.rotateBy.mockReturnValueOnce({ message: "no ground there" } as never);
    views.turnFullMap(10);
    expect(hud.showNotice).toHaveBeenCalledTimes(1);
  });
});
