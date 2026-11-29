import type { Controls } from "./controls.js";

type Field = keyof Controls;

/** Driving keys by `KeyboardEvent.code`. */
export const KEY_TABLE: Readonly<Record<string, Field>> = Object.freeze({
  ArrowUp: "throttle",
  KeyW: "throttle",
  ArrowDown: "brake",
  KeyS: "brake",
  Space: "brake",
  ArrowLeft: "left",
  KeyA: "left",
  ArrowRight: "right",
  KeyD: "right",
});

/** Every code that drives the car. */
export const DRIVING_CODES: ReadonlySet<string> = new Set(Object.keys(KEY_TABLE));

export function isDrivingCode(code: string): boolean {
  return DRIVING_CODES.has(code);
}

/** Held driving keys. Pure: no DOM, no clock. */
export class KeyboardState {
  private readonly held = new Set<string>();

  keyDown(code: string): void {
    if (isDrivingCode(code)) this.held.add(code);
  }

  keyUp(code: string): void {
    this.held.delete(code);
  }

  /** Forget every key, for example when the window loses focus. */
  blur(): void {
    this.held.clear();
  }

  /** A fresh Controls object on every call. */
  read(): Controls {
    const on: Record<Field, boolean> = {
      throttle: false,
      brake: false,
      left: false,
      right: false,
    };
    for (const code of this.held) on[KEY_TABLE[code] as Field] = true;
    return on;
  }
}
