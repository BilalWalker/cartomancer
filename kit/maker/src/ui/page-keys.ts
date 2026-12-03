// Undo and redo from anywhere on the page. The drawing area reads its own
// keys, so after a press on a button of the Details panel, where the focus
// then is, Ctrl+Z did nothing. This decides for a key pressed outside the
// drawing area whether it means Undo or Redo. A field you type in keeps the
// keys for its own text.

import { actionFor } from "../keys.js";

export interface PageKeyEvent {
  key: string;
  ctrlKey?: boolean;
  metaKey?: boolean;
  shiftKey?: boolean;
  target?: unknown;
}

interface ElementLike {
  tagName?: string;
  type?: string;
  isContentEditable?: boolean;
}

/** Input types that hold no text of their own, so Ctrl+Z is free there. */
const NO_TEXT_TYPES: readonly string[] = ["checkbox", "radio", "color", "range", "button", "submit", "reset", "file"];

/** True when the element takes typed text, so the keys belong to it. */
export function takesText(target: unknown): boolean {
  if (typeof target !== "object" || target === null) return false;
  const el = target as ElementLike;
  if (el.isContentEditable === true) return true;
  const tag = (el.tagName ?? "").toUpperCase();
  if (tag === "TEXTAREA") return true;
  return tag === "INPUT" && !NO_TEXT_TYPES.includes((el.type ?? "text").toLowerCase());
}

/**
 * What a key pressed on the page means: "undo", "redo" or null. Null for a
 * key in the drawing area (`canvas`, which handles its own keys) and for a
 * key in a field that takes text.
 */
export function pageHistoryKey(event: PageKeyEvent, canvas: unknown): "undo" | "redo" | null {
  if (event.target === canvas || takesText(event.target)) return null;
  const action = actionFor({
    key: event.key,
    ctrl: event.ctrlKey === true,
    meta: event.metaKey === true,
    shift: event.shiftKey === true,
  });
  return action?.type === "undo" || action?.type === "redo" ? action.type : null;
}
