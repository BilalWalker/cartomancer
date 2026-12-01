// Start-up of the Map_Maker page. The clock and the DOM enter only here and
// under `src/ui/`.

import type { CanvasLike } from "@kit/index.js";
import { blankDocument } from "./model/blank.js";
import { DEFAULT_SIZE } from "./model/serialize.js";
import { applyTheme } from "./theme.js";
import { helpIntro, status, statusViewProblem } from "./voice.js";
import { mountEditorView } from "./ui/editor-view.js";
import type { EditorCanvasElement, MountedEditor } from "./ui/editor-view.js";
import { mountInput } from "./ui/input.js";
import type { ButtonLike, InputCanvas } from "./ui/input.js";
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

  // The editor canvas, showing an empty Document. The input comes first, so
  // that it decides on pointer-down whether a drag pans (see input.ts).
  const doc = blankDocument(DEFAULT_SIZE);
  const canvas = byId("editor-canvas");
  let editor: MountedEditor | undefined;
  const button = (id: string): ButtonLike => byId(id) as unknown as ButtonLike;
  mountInput(canvas as unknown as InputCanvas, {
    document: doc,
    editor: () => {
      if (editor === undefined) throw new Error("editor-not-mounted");
      return editor;
    },
    statusLine,
    announce: byId("selection-announce"),
    toolButtons: {
      select: button("tool-select"),
      road: button("tool-road"),
      place: button("tool-place"),
      area: button("tool-area"),
      block: button("tool-block"),
      building: button("tool-building"),
      picture: button("tool-picture"),
    },
    undoButton: button("btn-undo"),
    redoButton: button("btn-redo"),
    helpButton: button("btn-help"),
    onHelp: () => {
      statusLine.textContent = helpIntro;
    },
  });
  const mounted = mountEditorView(canvas as unknown as EditorCanvasElement, {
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
  editor = mounted;
}

start();
