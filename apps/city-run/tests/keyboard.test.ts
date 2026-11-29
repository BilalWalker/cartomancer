import { describe, expect, it } from "vitest";
import { NO_CONTROLS } from "../src/input/controls.js";
import { DRIVING_CODES, KeyboardState, isDrivingCode } from "../src/input/keyboard.js";

const CASES: [string, string][] = [
  ["ArrowUp", "throttle"],
  ["KeyW", "throttle"],
  ["ArrowDown", "brake"],
  ["KeyS", "brake"],
  ["Space", "brake"],
  ["ArrowLeft", "left"],
  ["KeyA", "left"],
  ["ArrowRight", "right"],
  ["KeyD", "right"],
];

describe("KeyboardState", () => {
  it("starts with everything off", () => {
    expect(new KeyboardState().read()).toEqual(NO_CONTROLS);
  });

  it.each(CASES)("%s turns on only %s", (code, field) => {
    const k = new KeyboardState();
    k.keyDown(code);
    expect(k.read()).toEqual({ ...NO_CONTROLS, [field]: true });
    k.keyUp(code);
    expect(k.read()).toEqual(NO_CONTROLS);
  });

  it("combines two keys for different fields", () => {
    const k = new KeyboardState();
    k.keyDown("KeyW");
    k.keyDown("ArrowLeft");
    expect(k.read()).toEqual({ ...NO_CONTROLS, throttle: true, left: true });
  });

  it("keeps a field on while one of its two keys is still held", () => {
    const k = new KeyboardState();
    k.keyDown("ArrowUp");
    k.keyDown("KeyW");
    k.keyUp("ArrowUp");
    expect(k.read().throttle).toBe(true);
    k.keyUp("KeyW");
    expect(k.read().throttle).toBe(false);
  });

  it("repeated key down is one hold", () => {
    const k = new KeyboardState();
    k.keyDown("KeyD");
    k.keyDown("KeyD");
    k.keyUp("KeyD");
    expect(k.read().right).toBe(false);
  });

  it("blur clears everything", () => {
    const k = new KeyboardState();
    for (const [code] of CASES) k.keyDown(code);
    k.blur();
    expect(k.read()).toEqual(NO_CONTROLS);
  });

  it("ignores unknown codes", () => {
    const k = new KeyboardState();
    k.keyDown("KeyQ");
    k.keyDown("Enter");
    expect(k.read()).toEqual(NO_CONTROLS);
    k.keyUp("KeyQ");
    expect(k.read()).toEqual(NO_CONTROLS);
  });

  it("read returns a fresh object each time", () => {
    const k = new KeyboardState();
    const a = k.read();
    const b = k.read();
    expect(a).not.toBe(b);
    k.keyDown("KeyW");
    expect(a.throttle).toBe(false);
  });
});

describe("driving codes", () => {
  it("lists exactly the table keys", () => {
    expect([...DRIVING_CODES].sort()).toEqual(CASES.map((c) => c[0]).sort());
    expect(isDrivingCode("Space")).toBe(true);
    expect(isDrivingCode("KeyM")).toBe(false);
  });
});
