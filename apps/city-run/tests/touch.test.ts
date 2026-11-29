import { describe, expect, it } from "vitest";
import { NO_CONTROLS } from "../src/input/controls.js";
import { TouchState } from "../src/input/touch.js";

describe("TouchState", () => {
  it("starts with nothing held", () => {
    expect(new TouchState().read()).toEqual(NO_CONTROLS);
  });

  it("maps each button to its control and clears on release", () => {
    const t = new TouchState();
    t.press("gas", 1);
    expect(t.read()).toEqual({ ...NO_CONTROLS, throttle: true });
    t.release(1);
    expect(t.read()).toEqual(NO_CONTROLS);
    t.press("left", 1);
    expect(t.read().left).toBe(true);
    t.press("right", 2);
    expect(t.read().right).toBe(true);
    t.release(1);
    t.release(2);
    t.press("brake", 3);
    expect(t.read()).toEqual({ ...NO_CONTROLS, brake: true });
  });

  it("holds two buttons for two pointers", () => {
    const t = new TouchState();
    t.press("gas", 1);
    t.press("left", 2);
    expect(t.read()).toEqual({ ...NO_CONTROLS, throttle: true, left: true });
  });

  it("releasing one pointer leaves the other held", () => {
    const t = new TouchState();
    t.press("gas", 1);
    t.press("left", 2);
    t.release(1);
    expect(t.read()).toEqual({ ...NO_CONTROLS, left: true });
  });

  it("keeps a button on until both pointers on it lift", () => {
    const t = new TouchState();
    t.press("gas", 1);
    t.press("gas", 2);
    t.release(1);
    expect(t.read().throttle).toBe(true);
    t.release(2);
    expect(t.read().throttle).toBe(false);
  });

  it("cancel releases like release", () => {
    const t = new TouchState();
    t.press("right", 4);
    t.cancel(4);
    expect(t.read()).toEqual(NO_CONTROLS);
  });

  it("ignores an unknown pointer", () => {
    const t = new TouchState();
    t.press("gas", 1);
    t.release(99);
    t.cancel(98);
    expect(t.read().throttle).toBe(true);
  });

  it("moves a pointer that slides to another button", () => {
    const t = new TouchState();
    t.press("left", 1);
    t.press("right", 1);
    expect(t.read()).toEqual({ ...NO_CONTROLS, right: true });
    t.release(1);
    expect(t.read()).toEqual(NO_CONTROLS);
  });

  it("releaseAll clears everything", () => {
    const t = new TouchState();
    t.press("gas", 1);
    t.press("left", 2);
    t.press("gas", 3);
    t.releaseAll();
    expect(t.read()).toEqual(NO_CONTROLS);
  });
});
