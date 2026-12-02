// Page shell wiring: words from the voice file, the layout flag, the tabs.
// Works on anything shaped like the DOM parts it touches, so tests can pass
// small fakes. The real page gets `document` from `main.ts`.

import { pageText, status } from "../voice.js";

/** The width from which the page is a full editor (the Editing_Width). */
export const editingWidthQuery = "(min-width:720px)";

/** The width in pixels from which every Tool is offered (the Editing_Width). */
export const EDITING_WIDTH = 720;

export interface Layout {
  /** At or above the Editing_Width: every Tool is offered. */
  editing: boolean;
  /** The Tool buttons are shown. */
  tools: boolean;
  /** The plain note about editing needing a wider screen is shown. */
  note: boolean;
  /** The Draw view and Try_It are two tabs. */
  tabs: boolean;
}

/** The layout choice, decided by the width alone. */
export function layoutFor(width: number): Layout {
  const editing = width >= EDITING_WIDTH;
  return { editing, tools: editing, note: !editing, tabs: !editing };
}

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

export interface TabButton extends TabTarget {
  focus(): void;
  addEventListener(type: "click", listener: () => void): void;
  addEventListener(type: "keydown", listener: (event: TabKeyEvent) => void): void;
}

export interface TabKeyEvent {
  key: string;
  preventDefault(): void;
}

/** The tab a key moves to: arrows wrap, Home and End jump. Null for other keys. */
export function tabAfterKey(current: PageView, key: string): PageView | null {
  const order: PageView[] = ["draw", "try"];
  const at = order.indexOf(current);
  if (key === "ArrowRight" || key === "ArrowDown") return order[(at + 1) % order.length]!;
  if (key === "ArrowLeft" || key === "ArrowUp") return order[(at + order.length - 1) % order.length]!;
  if (key === "Home") return order[0]!;
  if (key === "End") return order[order.length - 1]!;
  return null;
}

/** Click selects a tab; arrow keys move between the tabs and focus the new one. */
export function wireTabs(tabs: Record<PageView, TabButton>, select: (view: PageView) => void): void {
  for (const view of ["draw", "try"] as const) {
    tabs[view].addEventListener("click", () => select(view));
    tabs[view].addEventListener("keydown", (event) => {
      const next = tabAfterKey(view, event.key);
      if (next === null) return;
      event.preventDefault();
      select(next);
      tabs[next].focus();
    });
  }
}

/** Switches the narrow-screen tab. The styles show the Draw view or the Try_It region. */
export function applyView(
  root: LayoutTarget,
  tabs: Record<PageView, TabTarget>,
  statusLine: { textContent: string | null },
  view: PageView,
): void {
  root.dataset["view"] = view;
  tabs.draw.setAttribute("aria-selected", String(view === "draw"));
  tabs.try.setAttribute("aria-selected", String(view === "try"));
  tabs.draw.setAttribute("tabindex", view === "draw" ? "0" : "-1");
  tabs.try.setAttribute("tabindex", view === "try" ? "0" : "-1");
  statusLine.textContent = status.ready;
}
