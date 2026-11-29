import { isDrivingCode, type KeyboardState } from "./keyboard.js";

/** The part of a key event that bindKeyboard uses. */
export interface KeyEventLike {
  readonly code: string;
  readonly repeat?: boolean;
  preventDefault(): void;
}

/** A window-like target. Pure structural type, so tests need no DOM. */
export interface KeyTarget {
  addEventListener(type: "keydown" | "keyup", listener: (event: KeyEventLike) => void): void;
  addEventListener(type: "blur", listener: () => void): void;
  removeEventListener(type: "keydown" | "keyup", listener: (event: KeyEventLike) => void): void;
  removeEventListener(type: "blur", listener: () => void): void;
}

/**
 * Connects a target's key events to a KeyboardState.
 *
 * Rules:
 * - Driving keydown while `isActive()`: the key is held and the default
 *   action is prevented (arrows and Space do not scroll the page).
 * - Driving keydown while not active (map overlay open): ignored, the
 *   default action is left alone, and the held state is cleared once, at
 *   the first ignored keydown, so nothing stays held under the overlay.
 * - keyup always releases the key; its default is prevented only when
 *   active and the key is a driving key.
 * - blur clears everything.
 * - Keys that do not drive the car are never touched or prevented.
 *
 * Returns a function that removes every listener.
 */
export function bindKeyboard(
  target: KeyTarget,
  state: KeyboardState,
  isActive: () => boolean,
): () => void {
  let clearedWhileInactive = false;

  const onKeyDown = (event: KeyEventLike): void => {
    if (!isDrivingCode(event.code)) return;
    if (isActive()) {
      clearedWhileInactive = false;
      state.keyDown(event.code);
      event.preventDefault();
    } else if (!clearedWhileInactive) {
      clearedWhileInactive = true;
      state.blur();
    }
  };

  const onKeyUp = (event: KeyEventLike): void => {
    state.keyUp(event.code);
    if (isDrivingCode(event.code) && isActive()) event.preventDefault();
  };

  const onBlur = (): void => {
    state.blur();
  };

  target.addEventListener("keydown", onKeyDown);
  target.addEventListener("keyup", onKeyUp);
  target.addEventListener("blur", onBlur);

  return () => {
    target.removeEventListener("keydown", onKeyDown);
    target.removeEventListener("keyup", onKeyUp);
    target.removeEventListener("blur", onBlur);
  };
}
