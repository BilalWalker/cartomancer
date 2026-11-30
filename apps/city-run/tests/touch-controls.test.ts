import { describe, expect, it } from "vitest";
import {
  TOUCH_BUTTONS,
  TOUCH_BUTTON_MIN_PX,
  TOUCH_CONTROLS_CSS,
  bindTouchControls,
  buildTouchControls,
  type DocLike,
  type ElementLike,
  type TouchEventLike,
  type TouchEventType,
  type TouchRootLike,
  type TouchTargetLike,
} from "../src/input/touch-controls.js";
import { TouchState } from "../src/input/touch.js";

class StubEl implements ElementLike, TouchTargetLike {
  textContent: string | null = null;
  readonly attrs = new Map<string, string>();
  readonly children: StubEl[] = [];
  captured: number[] = [];
  constructor(readonly tag: string) {}
  setAttribute(name: string, value: string): void {
    this.attrs.set(name, value);
  }
  getAttribute(name: string): string | null {
    return this.attrs.get(name) ?? null;
  }
  appendChild(child: ElementLike): void {
    this.children.push(child as StubEl);
  }
  closest(selector: string): TouchTargetLike | null {
    return selector === "[data-button]" && this.attrs.has("data-button") ? this : null;
  }
  setPointerCapture(id: number): void {
    this.captured.push(id);
  }
}

const doc: DocLike = { createElement: (tag) => new StubEl(tag) };

type Listener = (event: TouchEventLike) => void;

class StubRoot implements TouchRootLike {
  readonly listeners = new Map<string, Set<Listener>>();
  addEventListener(type: TouchEventType, l: Listener): void {
    const set = this.listeners.get(type) ?? new Set<Listener>();
    set.add(l);
    this.listeners.set(type, set);
  }
  removeEventListener(type: TouchEventType, l: Listener): void {
    this.listeners.get(type)?.delete(l);
  }
  fire(type: TouchEventType, target: StubEl | null, pointerId: number): boolean {
    let prevented = false;
    const event: TouchEventLike = {
      pointerId,
      target,
      preventDefault: () => {
        prevented = true;
      },
    };
    for (const l of [...(this.listeners.get(type) ?? [])]) l(event);
    return prevented;
  }
  count(): number {
    let n = 0;
    for (const s of this.listeners.values()) n += s.size;
    return n;
  }
}

describe("buildTouchControls", () => {
  const root = buildTouchControls(doc) as StubEl;

  it("is a labelled group", () => {
    expect(root.getAttribute("role")).toBe("group");
    expect(root.getAttribute("aria-label")).toBe("Touch controls");
  });

  it("has four buttons in order with labels and accessible names", () => {
    expect(root.children.map((b) => b.textContent)).toEqual(["Left", "Right", "Gas", "Brake"]);
    expect(root.children.map((b) => b.getAttribute("aria-label"))).toEqual([
      "Steer left",
      "Steer right",
      "Gas",
      "Brake",
    ]);
    expect(root.children.map((b) => b.getAttribute("data-button"))).toEqual(
      TOUCH_BUTTONS.map((b) => b.id),
    );
  });

  it("makes every button a plain button", () => {
    for (const b of root.children) {
      expect(b.tag).toBe("button");
      expect(b.getAttribute("type")).toBe("button");
    }
  });
});

function setup() {
  const root = buildTouchControls(doc) as StubEl;
  const [left, right, gas, brake] = root.children as [StubEl, StubEl, StubEl, StubEl];
  const events = new StubRoot();
  const state = new TouchState();
  const unbind = bindTouchControls(events, state);
  return { events, state, unbind, left, right, gas, brake };
}

describe("bindTouchControls", () => {
  it("pointerdown presses, captures and prevents default; pointerup releases", () => {
    const { events, state, gas } = setup();
    expect(events.fire("pointerdown", gas, 1)).toBe(true);
    expect(state.read().throttle).toBe(true);
    expect(gas.captured).toEqual([1]);
    events.fire("pointerup", gas, 1);
    expect(state.read().throttle).toBe(false);
  });

  it("pointercancel and lostpointercapture clear the press", () => {
    const { events, state, left, brake } = setup();
    events.fire("pointerdown", left, 1);
    events.fire("pointercancel", left, 1);
    expect(state.read().left).toBe(false);
    events.fire("pointerdown", brake, 2);
    events.fire("lostpointercapture", brake, 2);
    expect(state.read().brake).toBe(false);
  });

  it("holds two buttons with two pointers", () => {
    const { events, state, right, gas } = setup();
    events.fire("pointerdown", right, 1);
    events.fire("pointerdown", gas, 2);
    expect(state.read()).toMatchObject({ right: true, throttle: true });
    events.fire("pointerup", right, 1);
    expect(state.read()).toMatchObject({ right: false, throttle: true });
  });

  it("ignores presses outside the buttons", () => {
    const { events, state } = setup();
    expect(events.fire("pointerdown", new StubEl("div"), 1)).toBe(false);
    expect(events.fire("pointerdown", null, 2)).toBe(false);
    expect(state.read()).toEqual({ throttle: false, brake: false, left: false, right: false });
  });

  it("prevents the context menu", () => {
    const { events, gas } = setup();
    expect(events.fire("contextmenu", gas, 1)).toBe(true);
  });

  it("unbind removes every listener", () => {
    const { events, state, unbind, gas } = setup();
    expect(events.count()).toBe(5);
    unbind();
    expect(events.count()).toBe(0);
    events.fire("pointerdown", gas, 1);
    expect(state.read().throttle).toBe(false);
  });
});

describe("TOUCH_CONTROLS_CSS", () => {
  it("sets a 56 px minimum width and height", () => {
    expect(TOUCH_BUTTON_MIN_PX).toBe(56);
    expect(TOUCH_CONTROLS_CSS).toContain("min-width: 56px");
    expect(TOUCH_CONTROLS_CSS).toContain("min-height: 56px");
  });

  it("groups Left and Right on the left, Gas and Brake on the right", () => {
    expect(TOUCH_BUTTONS.map((b) => b.id)).toEqual(["left", "right", "gas", "brake"]);
    expect(TOUCH_CONTROLS_CSS).toMatch(/button:nth-child\(3\)\s*\{\s*margin-left:\s*auto/);
  });

  it("is semi-opaque so the road stays visible", () => {
    expect(TOUCH_CONTROLS_CSS).toMatch(/opacity:\s*0\.\d+/);
  });

  it("has the stable selectors and touch rules", () => {
    expect(TOUCH_CONTROLS_CSS).toContain(".touch-controls button");
    expect(TOUCH_CONTROLS_CSS).toContain("touch-action: none");
    expect(TOUCH_CONTROLS_CSS).toContain("user-select: none");
    expect(TOUCH_CONTROLS_CSS).toContain("-webkit-tap-highlight-color: transparent");
  });

  it("has no hex colour", () => {
    expect(TOUCH_CONTROLS_CSS).not.toContain("#");
  });
});
