import { describe, expect, it } from "vitest";
import { bindKeyboard, type KeyEventLike, type KeyTarget } from "../src/input/bind-keyboard.js";
import { KeyboardState } from "../src/input/keyboard.js";

type Listener = (event: KeyEventLike) => void;

class StubTarget implements KeyTarget {
  readonly listeners = new Map<string, Set<Listener>>();

  addEventListener(type: string, listener: Listener): void {
    const set = this.listeners.get(type) ?? new Set<Listener>();
    set.add(listener);
    this.listeners.set(type, set);
  }

  removeEventListener(type: string, listener: Listener): void {
    this.listeners.get(type)?.delete(listener);
  }

  count(): number {
    let n = 0;
    for (const set of this.listeners.values()) n += set.size;
    return n;
  }

  /** Fires an event and returns whether preventDefault was called. */
  fire(type: string, code = ""): boolean {
    let prevented = false;
    const event: KeyEventLike = {
      code,
      preventDefault: () => {
        prevented = true;
      },
    };
    for (const l of [...(this.listeners.get(type) ?? [])]) l(event);
    return prevented;
  }
}

function setup(active = true) {
  const target = new StubTarget();
  const state = new KeyboardState();
  const flag = { active };
  const unbind = bindKeyboard(target, state, () => flag.active);
  return { target, state, flag, unbind };
}

describe("bindKeyboard", () => {
  it("holds a driving key and prevents default while active", () => {
    const { target, state } = setup();
    expect(target.fire("keydown", "ArrowUp")).toBe(true);
    expect(state.read().throttle).toBe(true);
    expect(target.fire("keydown", "Space")).toBe(true);
    expect(state.read().brake).toBe(true);
  });

  it("ignores driving keys while inactive and leaves default alone", () => {
    const { target, state } = setup(false);
    expect(target.fire("keydown", "ArrowLeft")).toBe(false);
    expect(state.read().left).toBe(false);
  });

  it("clears held keys at the first ignored driving keydown", () => {
    const { target, state, flag } = setup();
    target.fire("keydown", "KeyW");
    flag.active = false;
    expect(state.read().throttle).toBe(true);
    target.fire("keydown", "KeyA");
    expect(state.read().throttle).toBe(false);
    expect(state.read().left).toBe(false);
  });

  it("never touches or prevents non-driving keys", () => {
    const { target, state } = setup();
    for (const code of ["KeyM", "Escape", "Enter"]) {
      expect(target.fire("keydown", code)).toBe(false);
      expect(target.fire("keyup", code)).toBe(false);
    }
    expect(state.read()).toEqual({ throttle: false, brake: false, left: false, right: false });
  });

  it("releases on keyup, also while inactive", () => {
    const { target, state, flag } = setup();
    target.fire("keydown", "KeyD");
    expect(target.fire("keyup", "KeyD")).toBe(true);
    expect(state.read().right).toBe(false);
    target.fire("keydown", "KeyD");
    flag.active = false;
    expect(target.fire("keyup", "KeyD")).toBe(false);
    expect(state.read().right).toBe(false);
  });

  it("clears everything on blur", () => {
    const { target, state } = setup();
    target.fire("keydown", "KeyW");
    target.fire("keydown", "KeyA");
    target.fire("blur");
    expect(state.read()).toEqual({ throttle: false, brake: false, left: false, right: false });
  });

  it("unbind removes every listener", () => {
    const { target, state, unbind } = setup();
    expect(target.count()).toBe(3);
    unbind();
    expect(target.count()).toBe(0);
    expect(target.fire("keydown", "KeyW")).toBe(false);
    expect(state.read().throttle).toBe(false);
  });
});
