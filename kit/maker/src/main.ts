// Start-up of the Map_Maker page. The clock and the DOM enter only here and
// under `src/ui/`.

import type { CanvasLike } from "@kit/index.js";
import { blankDocument } from "./model/blank.js";
import { DEFAULT_SIZE } from "./model/serialize.js";
import { applyTheme } from "./theme.js";
import { status, statusViewProblem } from "./voice.js";
import { mountEditorView } from "./ui/editor-view.js";
import type { EditorCanvasElement } from "./ui/editor-view.js";
import { browserScheduler } from "./ui/scheduler.js";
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

  // The editor canvas, showing an empty Document. Tools come with later tasks,
  // so for now a plain drag pans.
  const doc = blankDocument(DEFAULT_SIZE);
  const mounted = mountEditorView(byId("editor-canvas") as unknown as EditorCanvasElement, {
    frames: browserScheduler(window),
    document: doc,
    pixelRatio: () => window.devicePixelRatio || 1,
    createOffscreen: (width, height) => new OffscreenCanvas(width, height) as unknown as CanvasLike,
    onNote: (text) => {
      statusLine.textContent = text ?? status.ready;
    },
  });
  if ("message" in mounted) {
    statusLine.textContent = statusViewProblem(mounted.message);
    return;
  }
  mounted.setPrimaryDragPans(true);
}

start();
