// Start-up of the Map_Maker page. The clock and the DOM enter only here and
// under `src/ui/`.

import { applyTheme } from "./theme.js";
import { applyEditing, applyPageText, applyView, editingWidthQuery } from "./ui/page.js";
import type { PageView, TabTarget, TextRoot } from "./ui/page.js";

function byId(id: string): HTMLElement {
  const el = document.getElementById(id);
  if (el === null) throw new Error(`missing:${id}`);
  return el;
}

function start(): void {
  const root = document.documentElement;
  applyTheme(root);
  applyPageText(document as unknown as TextRoot);

  const note = byId("narrow-note");
  const tabs: Record<PageView, TabTarget> = { draw: byId("tab-draw"), try: byId("tab-try") };
  const statusLine = byId("status-line");

  // One listener decides the layout; the rest of the page gets a boolean.
  const wide = window.matchMedia(editingWidthQuery);
  applyEditing(root, note, wide.matches);
  wide.addEventListener("change", (event) => {
    applyEditing(root, note, event.matches);
    applyView(root, tabs, statusLine, "draw");
  });

  byId("tab-draw").addEventListener("click", () => applyView(root, tabs, statusLine, "draw"));
  byId("tab-try").addEventListener("click", () => applyView(root, tabs, statusLine, "try"));
}

start();
