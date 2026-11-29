import type { Controls } from "./controls.js";

/** The four on-screen buttons. */
export type TouchButtonId = "left" | "right" | "gas" | "brake";

/**
 * Which buttons are held by which pointers. Pure: no DOM, no clock.
 *
 * Mapping to Controls: left -> left, right -> right, gas -> throttle,
 * brake -> brake. A field is on while at least one pointer holds its
 * button, so two fingers on one button stay on until both lift.
 *
 * A pointer holds at most one button. Pressing a second button without
 * releasing first moves that pointer to the new button (a finger sliding
 * between buttons).
 */
export class TouchState {
  private readonly held = new Map<number, TouchButtonId>();

  /** Pointer `pointerId` presses `button`; a previously held button is let go. */
  press(button: TouchButtonId, pointerId: number): void {
    this.held.set(pointerId, button);
  }

  /** Release whichever button the pointer held. Unknown pointers are ignored. */
  release(pointerId: number): void {
    this.held.delete(pointerId);
  }

  /** The browser cancelled the pointer. Same effect as release. */
  cancel(pointerId: number): void {
    this.release(pointerId);
  }

  /** Release every pointer. */
  releaseAll(): void {
    this.held.clear();
  }

  /** Current controls. */
  read(): Controls {
    let left = false;
    let right = false;
    let throttle = false;
    let brake = false;
    for (const b of this.held.values()) {
      if (b === "left") left = true;
      else if (b === "right") right = true;
      else if (b === "gas") throttle = true;
      else brake = true;
    }
    return { throttle, brake, left, right };
  }
}
