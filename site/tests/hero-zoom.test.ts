import fc from "fast-check";
import { describe, expect, it, vi } from "vitest";
import {
  HINT_MS,
  ZOOM_BUTTON_FACTOR,
  createHintRule,
  hintRules,
  touchAction,
  wheelAction,
} from "../src/core/hero-zoom.js";
import { pageVoice } from "../src/core/page-voice.js";
import { createHeroZoom, TAP_MAX_MOVE_PX } from "../src/dom/hero-zoom.js";
import type { GuardEvent, HeroZoomAttachment } from "../src/dom/hero-zoom.js";

describe("wheelAction", () => {
  it("leaves a plain wheel to the page", () => {
    expect(wheelAction({ deltaY: 120 })).toEqual({ kind: "scroll" });
    expect(wheelAction({ ctrlKey: false, deltaY: -300 })).toEqual({ kind: "scroll" });
  });

  it("zooms in on a negative and out on a positive deltaY with Ctrl held", () => {
    const out = wheelAction({ ctrlKey: true, deltaY: 100 });
    const inn = wheelAction({ ctrlKey: true, deltaY: -100 });
    expect(out).toEqual({ kind: "zoom", factor: 0.5 });
    expect(inn).toEqual({ kind: "zoom", factor: 2 });
    const small = wheelAction({ ctrlKey: true, deltaY: 10 });
    expect(small.kind === "zoom" && small.factor < 1 && small.factor > 0.9).toBe(true);
  });

  it("converts line-mode deltas to pixels", () => {
    const lines = wheelAction({ ctrlKey: true, deltaY: 3, deltaMode: 1 });
    const pixels = wheelAction({ ctrlKey: true, deltaY: 48, deltaMode: 0 });
    expect(lines).toEqual(pixels);
  });

  it("keeps every factor between 0.5 and 2", () => {
    fc.assert(
      fc.property(fc.double({ min: -1e6, max: 1e6, noNaN: true }), fc.constantFrom(0, 1, 2), (deltaY, deltaMode) => {
        const action = wheelAction({ ctrlKey: true, deltaY, deltaMode });
        expect(action.kind).toBe("zoom");
        if (action.kind === "zoom") {
          expect(action.factor).toBeGreaterThanOrEqual(0.5);
          expect(action.factor).toBeLessThanOrEqual(2);
        }
      }),
    );
  });
});

describe("touchAction", () => {
  const a = { x: 100, y: 100 };
  const b = { x: 200, y: 100 };

  it("gives the midpoint move and factor 1 for two touches that move together", () => {
    const move = touchAction([a, b], [{ x: 130, y: 90 }, { x: 230, y: 90 }]);
    expect(move.dx).toBeCloseTo(30);
    expect(move.dy).toBeCloseTo(-10);
    expect(move.factor).toBeCloseTo(1);
    expect(move.midpoint).toEqual({ x: 180, y: 90 });
  });

  it("gives a factor above 1 held at 2 for touches that move apart", () => {
    expect(touchAction([a, b], [{ x: 50, y: 100 }, { x: 250, y: 100 }]).factor).toBeCloseTo(2);
    expect(touchAction([a, b], [{ x: 90, y: 100 }, { x: 210, y: 100 }]).factor).toBeCloseTo(1.2);
    expect(touchAction([a, b], [{ x: -500, y: 100 }, { x: 900, y: 100 }]).factor).toBe(2);
  });

  it("gives a factor below 1 held at 0.5 for touches that close", () => {
    expect(touchAction([a, b], [{ x: 125, y: 100 }, { x: 175, y: 100 }]).factor).toBeCloseTo(0.5);
    expect(touchAction([a, b], [{ x: 149, y: 100 }, { x: 151, y: 100 }]).factor).toBe(0.5);
  });

  it("keeps the factor in range for any positions", () => {
    const point = fc.record({ x: fc.double({ min: -1e4, max: 1e4, noNaN: true }), y: fc.double({ min: -1e4, max: 1e4, noNaN: true }) });
    fc.assert(
      fc.property(point, point, point, point, (p0, p1, c0, c1) => {
        const { factor } = touchAction([p0, p1], [c0, c1]);
        expect(factor).toBeGreaterThanOrEqual(0.5);
        expect(factor).toBeLessThanOrEqual(2);
      }),
    );
  });
});

describe("hint rules", () => {
  it("shows once when enabled and never when not", () => {
    const on = createHintRule({ enabled: true });
    expect([on.shouldShow(), on.shouldShow(), on.shouldShow()]).toEqual([true, false, false]);
    const off = createHintRule({ enabled: false });
    expect([off.shouldShow(), off.shouldShow()]).toEqual([false, false]);
  });

  it("enables the wheel hint for a fine pointer and the touch hint for a coarse-only device", () => {
    const desktop = hintRules({ fine: true, coarse: false });
    expect([desktop.wheel.shouldShow(), desktop.touch.shouldShow()]).toEqual([true, false]);
    const phone = hintRules({ fine: false, coarse: true });
    expect([phone.wheel.shouldShow(), phone.touch.shouldShow()]).toEqual([false, true]);
    const both = hintRules({ fine: true, coarse: true });
    expect([both.wheel.shouldShow(), both.touch.shouldShow()]).toEqual([true, false]);
  });
});

// ---- the guards on a fake section element and a fake kit handle ----

type Listener = (event: GuardEvent) => void;

interface Fake {
  zoom: ReturnType<typeof createHeroZoom>;
  canvas: { clientWidth: number; clientHeight: number; style: { touchAction?: string }; getBoundingClientRect(): { left: number; top: number } };
  handle: { pan: ReturnType<typeof vi.fn>; zoomAt: ReturnType<typeof vi.fn>; select: ReturnType<typeof vi.fn> };
  kitSaw: string[];
  announced: string[];
  scheduled: Array<{ ms: number; fn: () => void }>;
  hint: { textContent: string | null; hidden: boolean };
  input: { visitor: number; note: number };
  sectionListeners: Map<string, Array<{ listener: Listener; options: unknown }>>;
  buttons: { zoomIn: ReturnType<typeof button>; zoomOut: ReturnType<typeof button> };
  attachment: HeroZoomAttachment;
  /** Sends an event aimed at `target` through the section's capture listeners, then to the kit unless stopped. */
  send(type: string, fields?: Partial<GuardEvent>, target?: unknown): { prevented: number; stopped: number };
}

function button() {
  const listeners: Array<() => void> = [];
  return {
    addEventListener: (_type: string, l: () => void) => listeners.push(l),
    removeEventListener: (_type: string, l: () => void) => {
      const at = listeners.indexOf(l);
      if (at >= 0) listeners.splice(at, 1);
    },
    press: () => listeners.slice().forEach((l) => l()),
    count: () => listeners.length,
  };
}

function setup(kinds = { fine: true, coarse: false }): Fake {
  const canvas = { clientWidth: 400, clientHeight: 300, style: {} as { touchAction?: string }, getBoundingClientRect: () => ({ left: 10, top: 20 }) };
  const sectionListeners: Fake["sectionListeners"] = new Map();
  const section = {
    addEventListener: (type: string, listener: Listener, options?: unknown) => {
      sectionListeners.set(type, [...(sectionListeners.get(type) ?? []), { listener, options }]);
    },
    removeEventListener: (type: string, listener: Listener) => {
      sectionListeners.set(type, (sectionListeners.get(type) ?? []).filter((e) => e.listener !== listener));
    },
  };
  const kitSaw: string[] = [];
  const announced: string[] = [];
  const scheduled: Fake["scheduled"] = [];
  const hint = { textContent: "" as string | null, hidden: true };
  const buttons = { zoomIn: button(), zoomOut: button() };
  const zoom = createHeroZoom({
    section,
    buttons,
    hint,
    rules: hintRules(kinds),
    announce: (text) => announced.push(text),
    schedule: (ms, fn) => scheduled.push({ ms, fn }),
  });
  const handle = { pan: vi.fn(), zoomAt: vi.fn(), select: vi.fn() };
  const input = { visitor: 0, note: 0 };
  const attachment: HeroZoomAttachment = {
    handle,
    canvas,
    visitorInput: () => {
      input.visitor += 1;
    },
    noteInput: () => {
      input.note += 1;
    },
  };
  zoom.attach(attachment);
  const send: Fake["send"] = (type, fields = {}, target = canvas) => {
    let prevented = 0;
    let stopped = 0;
    let isStopped = false;
    const event: GuardEvent = {
      type,
      target,
      cancelable: true,
      ...fields,
      preventDefault: () => {
        prevented += 1;
      },
      stopPropagation: () => {
        stopped += 1;
        isStopped = true;
      },
    };
    for (const { listener, options } of sectionListeners.get(type) ?? []) {
      expect(options).toEqual({ capture: true, passive: false });
      listener(event);
    }
    if (!isStopped) kitSaw.push(type);
    return { prevented, stopped };
  };
  return { zoom, canvas, handle, kitSaw, announced, scheduled, hint, input, sectionListeners, buttons, attachment, send };
}

const finger = (identifier: number, x: number, y: number) => ({ identifier, clientX: x, clientY: y });

describe("Wheel_Guard", () => {
  it("never prevents a plain wheel, stops it before the kit, and does not zoom or note input", () => {
    const f = setup();
    const result = f.send("wheel", { deltaY: 120 });
    expect(result).toEqual({ prevented: 0, stopped: 1 });
    expect(f.kitSaw).toEqual([]);
    expect(f.handle.zoomAt).not.toHaveBeenCalled();
    expect(f.input).toEqual({ visitor: 0, note: 0 });
  });

  it("prevents Ctrl+wheel once, stops it, and zooms at the pointer in canvas pixels", () => {
    const f = setup();
    const result = f.send("wheel", { ctrlKey: true, deltaY: -100, clientX: 110, clientY: 120 });
    expect(result).toEqual({ prevented: 1, stopped: 1 });
    expect(f.kitSaw).toEqual([]);
    expect(f.handle.zoomAt).toHaveBeenCalledTimes(1);
    expect(f.handle.zoomAt).toHaveBeenCalledWith({ x: 100, y: 100 }, 2);
    expect(f.input).toEqual({ visitor: 1, note: 1 });
  });

  it("ignores a wheel aimed at something other than the canvas", () => {
    const f = setup();
    const result = f.send("wheel", { ctrlKey: true, deltaY: -100 }, {});
    expect(result).toEqual({ prevented: 0, stopped: 0 });
    expect(f.handle.zoomAt).not.toHaveBeenCalled();
  });

  it("shows the Wheel_Hint once on a plain wheel, hides it after 5 seconds and announces it once", () => {
    const f = setup();
    f.send("wheel", { deltaY: 100 });
    expect(f.hint.hidden).toBe(false);
    expect(f.hint.textContent).toBe(pageVoice.zoomHint());
    expect(f.announced).toEqual([pageVoice.zoomHint()]);
    expect(f.scheduled.map((s) => s.ms)).toEqual([HINT_MS]);
    f.scheduled[0]!.fn();
    expect(f.hint.hidden).toBe(true);
    f.send("wheel", { deltaY: 100 });
    expect(f.hint.hidden).toBe(true);
    expect(f.announced).toHaveLength(1);
  });

  it("shows no Wheel_Hint without a fine pointer", () => {
    const f = setup({ fine: false, coarse: true });
    f.send("wheel", { deltaY: 100 });
    expect(f.hint.hidden).toBe(true);
    expect(f.announced).toEqual([]);
  });
});

describe("Touch_Guard", () => {
  it("stops every touch event and every touch-type pointer event, and lets mouse and pen pointers through", () => {
    const f = setup();
    for (const type of ["touchstart", "touchmove", "touchend", "touchcancel"]) {
      expect(f.send(type, { touches: [finger(1, 50, 50)], changedTouches: [finger(1, 50, 50)] }).stopped).toBe(1);
    }
    for (const type of ["pointerdown", "pointermove", "pointerup", "pointercancel"]) {
      expect(f.send(type, { pointerType: "touch" }).stopped).toBe(1);
      expect(f.send(type, { pointerType: "mouse" }).stopped).toBe(0);
      expect(f.send(type, { pointerType: "pen" }).stopped).toBe(0);
    }
    // Only the mouse and pen events (two of each type) reached the kit.
    expect(f.kitSaw).toHaveLength(8);
    expect(f.kitSaw.every((type) => type.startsWith("pointer"))).toBe(true);
  });

  it("never prevents, pans or zooms for one finger, so the page scrolls", () => {
    const f = setup({ fine: false, coarse: true });
    let prevented = 0;
    prevented += f.send("touchstart", { touches: [finger(1, 60, 200)] }).prevented;
    for (let y = 190; y >= 100; y -= 30) prevented += f.send("touchmove", { touches: [finger(1, 60, y)] }).prevented;
    prevented += f.send("touchend", { touches: [], changedTouches: [finger(1, 60, 100)] }).prevented;
    expect(prevented).toBe(0);
    expect(f.handle.pan).not.toHaveBeenCalled();
    expect(f.handle.zoomAt).not.toHaveBeenCalled();
    expect(f.handle.select).not.toHaveBeenCalled();
    expect(f.input).toEqual({ visitor: 0, note: 0 });
  });

  it("prevents two fingers, pans by the midpoint move and zooms at the midpoint by the pinch factor", () => {
    const f = setup();
    expect(f.send("touchstart", { touches: [finger(1, 110, 120), finger(2, 210, 120)] }).prevented).toBe(1);
    const moved = f.send("touchmove", { touches: [finger(1, 140, 110), finger(2, 240, 110)] });
    expect(moved.prevented).toBe(1);
    expect(f.handle.pan).toHaveBeenCalledTimes(1);
    const [dx, dy, from] = f.handle.pan.mock.calls[0]!;
    expect(dx).toBeCloseTo(30);
    expect(dy).toBeCloseTo(-10);
    // The kit keeps the ground point under `from` under `from` + move: the previous midpoint.
    expect(from.x).toBeCloseTo(150);
    expect(from.y).toBeCloseTo(100);
    const [anchor, factor] = f.handle.zoomAt.mock.calls[0]!;
    expect(anchor).toEqual({ x: 190 - 10, y: 110 - 20 });
    expect(factor).toBeCloseTo(1);
    expect(f.input).toEqual({ visitor: 1, note: 1 });
    f.send("touchmove", { touches: [finger(1, 90, 110), finger(2, 290, 110)] });
    const [, pinch] = f.handle.zoomAt.mock.calls[1]!;
    expect(pinch).toBeCloseTo(2);
    f.send("touchmove", { touches: [finger(1, 190, 110), finger(2, 192, 110)] });
    expect(f.handle.zoomAt.mock.calls[2]![1]).toBe(0.5);
  });

  it("calls no preventDefault and no pan when the browser has taken the gesture over", () => {
    const f = setup();
    f.send("touchstart", { touches: [finger(1, 110, 120), finger(2, 210, 120)] });
    const result = f.send("touchmove", { cancelable: false, touches: [finger(1, 140, 110), finger(2, 240, 110)] });
    expect(result.prevented).toBe(0);
    expect(f.handle.pan).not.toHaveBeenCalled();
    expect(f.handle.zoomAt).not.toHaveBeenCalled();
  });

  it("does not start a pan when one of two fingers is lifted and the other stays down", () => {
    const f = setup();
    f.send("touchstart", { touches: [finger(1, 110, 120), finger(2, 210, 120)] });
    f.send("touchend", { touches: [finger(2, 210, 120)], changedTouches: [finger(1, 110, 120)] });
    const result = f.send("touchmove", { touches: [finger(2, 230, 140)] });
    expect(result.prevented).toBe(0);
    expect(f.handle.pan).not.toHaveBeenCalled();
    expect(f.handle.select).not.toHaveBeenCalled();
  });

  it("selects once with the canvas-local point for a tap under 5 px, and not for a longer move", () => {
    const f = setup();
    f.send("touchstart", { touches: [finger(1, 110, 120)] });
    f.send("touchmove", { touches: [finger(1, 112, 121)] });
    f.send("touchend", { touches: [], changedTouches: [finger(1, 112, 121)] });
    expect(f.handle.select).toHaveBeenCalledTimes(1);
    expect(f.handle.select).toHaveBeenCalledWith({ x: 102, y: 101 });
    expect(TAP_MAX_MOVE_PX).toBe(5);

    f.send("touchstart", { touches: [finger(1, 110, 120)] });
    f.send("touchmove", { touches: [finger(1, 110, 140)] });
    f.send("touchend", { touches: [], changedTouches: [finger(1, 110, 120)] });
    expect(f.handle.select).toHaveBeenCalledTimes(1);
  });

  it("does not select after a two-finger gesture", () => {
    const f = setup();
    f.send("touchstart", { touches: [finger(1, 110, 120)] });
    f.send("touchstart", { touches: [finger(1, 110, 120), finger(2, 210, 120)] });
    f.send("touchend", { touches: [finger(2, 210, 120)], changedTouches: [finger(1, 110, 120)] });
    f.send("touchend", { touches: [], changedTouches: [finger(2, 210, 120)] });
    expect(f.handle.select).not.toHaveBeenCalled();
  });

  it("sets touch-action to pan-y after a mount and after a remount", () => {
    const f = setup();
    expect(f.canvas.style.touchAction).toBe("pan-y");
    f.zoom.detach();
    f.canvas.style.touchAction = "none"; // what the kit's next mount writes
    f.zoom.attach(f.attachment);
    expect(f.canvas.style.touchAction).toBe("pan-y");
  });

  it("shows the Touch_Hint once on the first one-finger move for a coarse-only device, and announces it once", () => {
    const f = setup({ fine: false, coarse: true });
    f.send("touchstart", { touches: [finger(1, 60, 200)] });
    f.send("touchmove", { touches: [finger(1, 60, 150)] });
    expect(f.hint.hidden).toBe(false);
    expect(f.hint.textContent).toBe(pageVoice.touchHint());
    f.send("touchmove", { touches: [finger(1, 60, 100)] });
    expect(f.announced).toEqual([pageVoice.touchHint()]);
    f.scheduled[0]!.fn();
    expect(f.hint.hidden).toBe(true);
    f.send("touchmove", { touches: [finger(1, 60, 50)] });
    expect(f.hint.hidden).toBe(true);
  });

  it("shows no Touch_Hint when a fine pointer exists", () => {
    const f = setup({ fine: true, coarse: true });
    f.send("touchstart", { touches: [finger(1, 60, 200)] });
    f.send("touchmove", { touches: [finger(1, 60, 150)] });
    expect(f.hint.hidden).toBe(true);
    expect(f.announced).toEqual([]);
  });

  it("removes every listener on detach", () => {
    const f = setup();
    f.zoom.detach();
    for (const entries of f.sectionListeners.values()) expect(entries).toEqual([]);
    expect(f.buttons.zoomIn.count()).toBe(0);
    expect(f.buttons.zoomOut.count()).toBe(0);
  });
});

describe("Zoom_Buttons", () => {
  it("zoom in and out about the canvas centre, then note the input", () => {
    const f = setup();
    f.buttons.zoomIn.press();
    expect(f.handle.zoomAt).toHaveBeenLastCalledWith({ x: 200, y: 150 }, ZOOM_BUTTON_FACTOR);
    f.buttons.zoomOut.press();
    expect(f.handle.zoomAt).toHaveBeenLastCalledWith({ x: 200, y: 150 }, 1 / ZOOM_BUTTON_FACTOR);
    expect(f.input).toEqual({ visitor: 2, note: 2 });
  });
});
