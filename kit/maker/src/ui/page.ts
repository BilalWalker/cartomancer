// Page shell wiring: words from the voice file, the layout flag, the tabs.
// Works on anything shaped like the DOM parts it touches, so tests can pass
// small fakes. The real page gets `document` from `main.ts`.

import { pageText, status } from "../voice.js";

/** The width from which the page is a full editor (the Editing_Width). */
export const editingWidthQuery = "(min-width:720px)";

export interface TextTarget {
  dataset: Record<string, string | undefined>;
  textContent: string | null;
  setAttribute(name: string, value: string): void;
}

export interface TextRoot {
  querySelectorAll(selector: string): ArrayLike<TextTarget>;
}

/** Sets text and aria labels from the voice table. Returns the unknown keys. */
export function applyPageText(root: TextRoot, table: Record<string, string> = pageText): string[] {
  const unknown: string[] = [];
  for (const el of Array.from(root.querySelectorAll("[data-text]"))) {
    const key = el.dataset["text"] ?? "";
    const value = table[key];
    if (value === undefined) unknown.push(key);
    else el.textContent = value;
  }
  for (const el of Array.from(root.querySelectorAll("[data-label]"))) {
    const key = el.dataset["label"] ?? "";
    const value = table[key];
    if (value === undefined) unknown.push(key);
    else el.setAttribute("aria-label", value);
  }
  return unknown;
}

export interface LayoutTarget {
  dataset: Record<string, string | undefined>;
}

export interface NoteTarget {
  hidden: boolean;
}

/** Wide enough to edit: full editor. Narrower: the note, two tabs, no Tools. */
export function applyEditing(root: LayoutTarget, note: NoteTarget, editing: boolean): void {
  root.dataset["editing"] = editing ? "true" : "false";
  note.hidden = editing;
  if (editing) root.dataset["view"] = "draw";
}

export type PageView = "draw" | "try";

export interface TabTarget {
  setAttribute(name: string, value: string): void;
}

/** Switches the narrow-screen tab. The Try_It region itself comes in Stage 3. */
export function applyView(
  root: LayoutTarget,
  tabs: Record<PageView, TabTarget>,
  statusLine: { textContent: string | null },
  view: PageView,
): void {
  root.dataset["view"] = view;
  tabs.draw.setAttribute("aria-selected", String(view === "draw"));
  tabs.try.setAttribute("aria-selected", String(view === "try"));
  statusLine.textContent = view === "try" ? status.tryItLater : status.ready;
}
