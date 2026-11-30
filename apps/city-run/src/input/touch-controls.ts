import type { TouchButtonId, TouchState } from "./touch.js";

/** Smallest side of a touch button, in CSS pixels. */
export const TOUCH_BUTTON_MIN_PX = 56;

export interface TouchButtonSpec {
  readonly id: TouchButtonId;
  /** Visible text. */
  readonly label: string;
  /** Accessible name (aria-label). */
  readonly name: string;
}

/** The four buttons, in display order. */
export const TOUCH_BUTTONS: readonly TouchButtonSpec[] = [
  { id: "left", label: "Left", name: "Steer left" },
  { id: "right", label: "Right", name: "Steer right" },
  { id: "gas", label: "Gas", name: "Gas" },
  { id: "brake", label: "Brake", name: "Brake" },
];

/**
 * Style rules for the buttons. Colours come from the custom properties
 * --touch-button and --touch-button-text, set by the palette.
 */
export const TOUCH_CONTROLS_CSS = `.touch-controls {
  display: flex;
  gap: 8px;
  opacity: 0.85;
}
.touch-controls button:nth-child(3) {
  margin-left: auto;
}
.touch-controls button {
  min-width: ${TOUCH_BUTTON_MIN_PX}px;
  min-height: ${TOUCH_BUTTON_MIN_PX}px;
  pointer-events: auto;
  touch-action: none;
  user-select: none;
  -webkit-user-select: none;
  -webkit-tap-highlight-color: transparent;
  background: var(--touch-button);
  color: var(--touch-button-text);
}
`;

/** The part of an element that the builder uses. */
export interface ElementLike {
  textContent: string | null;
  setAttribute(name: string, value: string): void;
  appendChild(child: ElementLike): unknown;
}

/** The part of a document that the builder uses. */
export interface DocLike {
  createElement(tag: string): ElementLike;
}

/** Builds the container with the four buttons. Not attached anywhere. */
export function buildTouchControls(doc: DocLike): ElementLike {
  const root = doc.createElement("div");
  root.setAttribute("class", "touch-controls");
  root.setAttribute("role", "group");
  root.setAttribute("aria-label", "Touch controls");
  for (const spec of TOUCH_BUTTONS) {
    const button = doc.createElement("button");
    button.setAttribute("type", "button");
    button.setAttribute("data-button", spec.id);
    button.setAttribute("aria-label", spec.name);
    button.textContent = spec.label;
    root.appendChild(button);
  }
  return root;
}

/** A button as seen by an event: it knows its id and may capture a pointer. */
export interface TouchTargetLike {
  closest(selector: string): TouchTargetLike | null;
  getAttribute(name: string): string | null;
  setPointerCapture?(pointerId: number): void;
}

export interface TouchEventLike {
  readonly pointerId: number;
  readonly target: TouchTargetLike | null;
  preventDefault(): void;
}

export type TouchEventType =
  | "pointerdown"
  | "pointerup"
  | "pointercancel"
  | "lostpointercapture"
  | "contextmenu";

export interface TouchRootLike {
  addEventListener(type: TouchEventType, listener: (event: TouchEventLike) => void): void;
  removeEventListener(type: TouchEventType, listener: (event: TouchEventLike) => void): void;
}

const IDS: readonly string[] = TOUCH_BUTTONS.map((b) => b.id);

/**
 * Connects pointer events on the container (by delegation) to a
 * TouchState. Returns a function that removes every listener.
 */
export function bindTouchControls(root: TouchRootLike, state: TouchState): () => void {
  const onDown = (event: TouchEventLike): void => {
    const button = event.target?.closest("[data-button]") ?? null;
    const id = button?.getAttribute("data-button") ?? null;
    if (button === null || id === null || !IDS.includes(id)) return;
    state.press(id as TouchButtonId, event.pointerId);
    button.setPointerCapture?.(event.pointerId);
    event.preventDefault();
  };
  const onUp = (event: TouchEventLike): void => {
    state.release(event.pointerId);
  };
  const onCancel = (event: TouchEventLike): void => {
    state.cancel(event.pointerId);
  };
  const onMenu = (event: TouchEventLike): void => {
    event.preventDefault();
  };

  root.addEventListener("pointerdown", onDown);
  root.addEventListener("pointerup", onUp);
  root.addEventListener("pointercancel", onCancel);
  root.addEventListener("lostpointercapture", onCancel);
  root.addEventListener("contextmenu", onMenu);

  return () => {
    root.removeEventListener("pointerdown", onDown);
    root.removeEventListener("pointerup", onUp);
    root.removeEventListener("pointercancel", onCancel);
    root.removeEventListener("lostpointercapture", onCancel);
    root.removeEventListener("contextmenu", onMenu);
  };
}
