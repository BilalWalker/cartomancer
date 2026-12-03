// Input wiring: turns mouse, touch (pointer events) and keyboard events on
// the editor canvas into tool-machine events, applies what the machine
// answers (History steps, drag previews, undo and redo, zoom, pan, help,
// hints) and keeps the page in step: status line, screen-reader text for the
// selection, Tool bar and Undo/Redo buttons.
//
// Order matters in one place. The editor view (`mountEditorView`) decides on
// pointer-down whether a drag pans. This module decides that with
// `setPrimaryDragPans` (the Select tool on empty ground pans), so `mountInput`
// must be called BEFORE `mountEditorView` on the same canvas, with `editor`
// a function that returns the mounted editor once it exists. Its listeners
// then run first.
//
// Road points are placed when the pointer goes up (a tap or a click that did
// not move), so a pinch or a pan never leaves a stray point. Two taps in a
// row on the same spot finish the road, for the mouse and for a finger.

import { actionFor } from "../keys.js";
import type { KeyInput, ToolId } from "../keys.js";
import { WIRED_TOOLS } from "../keys.js";
import { History } from "../model/history.js";
import { createToolState, hitTest, step, tabIndexOf, tabList, withDocument } from "../model/tool-machine.js";
import type {
  Choice,
  CommitLabel,
  HintCode,
  StepResult,
  ToolCommand,
  ToolEvent,
  ToolState,
} from "../model/tool-machine.js";
import type { Document, ItemRef, Pt } from "../model/types.js";
import {
  hint as hintText,
  itemKindNames,
  selectionText,
  status,
  statusDrawing,
  statusSelected,
  statusTool,
  toolHints,
} from "../voice.js";
import type { EditorView, LoadOutcome } from "./editor-view.js";

/** Snap and hit radius on screen, in CSS pixels. */
export const RADIUS_PX = 12;
/** A pointer that moves farther than this between down and up is a drag, not a tap. */
export const TAP_SLOP_PX = 8;
/** Two taps within this time (milliseconds) and within `RADIUS_PX` finish a road. */
export const DOUBLE_TAP_MS = 350;

const LEFT_BUTTON = 0;
const MIDDLE_BUTTON = 1;

// --- what the module needs from the page --------------------------------------------

export interface InputCanvas {
  getBoundingClientRect(): { left: number; top: number };
  setPointerCapture(id: number): void;
  releasePointerCapture(id: number): void;
  addEventListener(type: string, listener: (event: never) => void): void;
  removeEventListener(type: string, listener: (event: never) => void): void;
  focus?(): void;
}

export interface ButtonLike {
  /** A tool that does nothing yet is hidden, not only greyed out. */
  hidden?: boolean;
  disabled: boolean;
  setAttribute(name: string, value: string): void;
  addEventListener(type: string, listener: () => void): void;
  removeEventListener(type: string, listener: () => void): void;
}

export interface TextLike {
  textContent: string | null;
}

/** The part of the mounted editor that this module uses. */
export interface InputEditor {
  view: Pick<EditorView, "camera" | "setScene" | "cameraChanged"> & {
    loadDocument(doc: Document): LoadOutcome;
  };
  setPrimaryDragPans(value: boolean): void;
  /** Makes the view work with the size the canvas has now, before a press is read. */
  ensureSize?(): void;
}

export interface InputDeps {
  document: Document;
  /** The mounted editor; called when an event comes, so it may be made after `mountInput`. */
  editor: () => InputEditor;
  statusLine: TextLike;
  /** A polite live region for the selection. */
  announce: TextLike;
  /** The one-line hint near the canvas; shows the hint of the active tool. */
  toolHint?: TextLike;
  /** Called with the tool state after each render (the kind lists follow the tool). */
  onState?: (state: ToolState) => void;
  toolButtons: Record<ToolId, ButtonLike>;
  undoButton: ButtonLike;
  redoButton: ButtonLike;
  helpButton?: ButtonLike;
  onHelp?: () => void;
  /** The Place Tool was used at a point: ask for a name and a category, then call `addPlace`. */
  onAskPlace?: (at: Pt) => void;
  gridStep?: number | null;
  /** Called after the shown Document or the selection changed (also by a drag preview). */
  onChange?: (change: { doc: Document; selection: ItemRef | null }) => void;
}

export interface CommitOptions {
  /** Forget the selection (a new or opened map has none). */
  clearSelection?: boolean;
  /** Fit the whole Work_Area_Size in view (a new or opened map). */
  fit?: boolean;
}

export interface InputController {
  readonly state: ToolState;
  readonly history: History<Document>;
  /**
   * Makes `doc` the present Document as one History step, for what the
   * panels do (New, Open, road settings, Join crossings). Returns false when
   * `doc` is the Document already shown.
   */
  commit(doc: Document, options?: CommitOptions): boolean;
  /** Selects an item (or nothing), for the Problems list. */
  select(ref: ItemRef | null): void;
  /** Passes a choice (Grid on, off, step) to the tool machine. */
  choose(choice: Choice): void;
  /** Adds a Place with the name and category the user gave, as one History step. */
  addPlace(at: Pt, name: string, category: string): void;
  destroy(): void;
}

interface PointerLike {
  pointerId: number;
  button: number;
  clientX: number;
  clientY: number;
  timeStamp?: number;
  preventDefault(): void;
}

interface KeyLike {
  key: string;
  ctrlKey?: boolean;
  shiftKey?: boolean;
  metaKey?: boolean;
  altKey?: boolean;
  preventDefault(): void;
}

// --- words for the status line ------------------------------------------------------

const labelText: Record<CommitLabel, string> = {
  road: status.roadAdded,
  move: status.moved,
  delete: status.deleted,
  place: status.placeAdded,
  area: status.areaAdded,
  block: status.blockAdded,
  "corner-added": status.cornerAdded,
  "corner-removed": status.cornerRemoved,
  landmark: status.landmarkAdded,
};

/** The status line for a state. A hint wins over a message, a message over the state. */
export function statusText(state: ToolState, hint: HintCode | null, message: string | null): string {
  if (hint !== null) return hintText(hint);
  if (message !== null) return message;
  if (state.drawing.length > 0) return statusDrawing(state.drawing.length);
  const sel = state.selection;
  if (sel !== null) return statusSelected(itemKindNames[sel.type], sel.id);
  return statusTool(state.tool);
}

// --- the wiring ---------------------------------------------------------------------

interface PointerRecord {
  start: Pt;
  /** Taken by a pan or a pinch, or not a primary button: the tools do not see it. */
  owned: boolean;
  moved: boolean;
}

function sameRef(a: ItemRef | null | undefined, b: ItemRef | null | undefined): boolean {
  if (a === undefined || b === undefined) return a === b;
  if (a === null || b === null) return a === b;
  return a.type === b.type && a.id === b.id && a.vertex === b.vertex;
}

function screenGap(a: Pt, b: Pt): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export function mountInput(canvas: InputCanvas, deps: InputDeps): InputController {
  let state = createToolState(deps.document, { gridStep: deps.gridStep ?? null });
  const history = new History(deps.document);
  let shown: Document = deps.document;
  let cursorVisible = false;
  let spaceHeld = false;
  let announced = "";
  let reportedDoc: Document | undefined;
  let reportedSelection: ItemRef | null | undefined;
  let lastTap: { at: number; screen: Pt } | null = null;
  const pointers = new Map<number, PointerRecord>();

  const local = (event: { clientX: number; clientY: number }): Pt => {
    const box = canvas.getBoundingClientRect();
    return { x: event.clientX - box.left, y: event.clientY - box.top };
  };

  /** Keeps the hit radius at 12 screen pixels whatever the zoom. */
  const refreshRadius = (): void => {
    const zoom = deps.editor().view.camera.camera.zoom;
    state = { ...state, options: { ...state.options, radiusWorld: RADIUS_PX / zoom } };
  };

  const toWorld = (screen: Pt): Pt => deps.editor().view.camera.toWorld(screen);

  // --- applying what the machine answers

  function applyCommand(command: ToolCommand): string | null {
    const editor = deps.editor();
    switch (command.type) {
      case "commit":
        history.push(command.doc);
        return labelText[command.label];
      case "working":
        return null;
      case "askPlace":
        deps.onAskPlace?.(command.at);
        return null;
      case "undo": {
        const doc = history.undo();
        if (doc === undefined) return status.nothingToUndo;
        state = withDocument(state, doc);
        return status.undone;
      }
      case "redo": {
        const doc = history.redo();
        if (doc === undefined) return status.nothingToRedo;
        state = withDocument(state, doc);
        return status.redone;
      }
      case "zoom": {
        const cam = editor.view.camera;
        const size = shown.size;
        if (command.dir === "fit") cam.fit(size);
        else cam.zoomAtCentre(command.dir === "in" ? 1.25 : 1 / 1.25);
        editor.view.cameraChanged();
        return null;
      }
      case "pan":
        editor.view.camera.panByKeys(Math.sign(command.dx), Math.sign(command.dy));
        editor.view.cameraChanged();
        return null;
      case "help":
        deps.onHelp?.();
        return null;
    }
  }

  function syncPage(): void {
    const editor = deps.editor();
    if (state.doc !== shown) {
      shown = state.doc;
      editor.view.loadDocument(shown);
    }
    editor.view.setScene({
      doc: shown,
      selection: state.selection,
      drawing: state.drawing,
      pointer: state.pointer,
      cursor: cursorVisible && (state.tool === "road" || state.tool === "place" || state.tool === "area" || state.tool === "block") ? state.cursor : null,
      gridStep: state.options.gridStep,
    });
    deps.undoButton.disabled = !history.canUndo();
    deps.redoButton.disabled = !history.canRedo();
    for (const [tool, button] of Object.entries(deps.toolButtons) as Array<[ToolId, ButtonLike]>) {
      button.disabled = !WIRED_TOOLS.includes(tool);
      button.hidden = !WIRED_TOOLS.includes(tool);
      button.setAttribute("aria-pressed", String(tool === state.tool));
    }
    if (deps.toolHint !== undefined && deps.toolHint.textContent !== toolHints[state.tool]) {
      deps.toolHint.textContent = toolHints[state.tool];
    }
    deps.onState?.(state);
    const sel = state.selection;
    const text = sel === null ? (announced === "" ? "" : status.nothingSelected) : selectionText(shown, sel);
    if (text !== announced) {
      announced = text;
      deps.announce.textContent = text;
    }
    if (deps.onChange !== undefined && (reportedDoc !== shown || !sameRef(reportedSelection, sel))) {
      reportedDoc = shown;
      reportedSelection = sel;
      deps.onChange({ doc: shown, selection: sel });
    }
  }

  /** Applies a machine answer. `quiet` leaves the status line alone (pointer moves). */
  function run(result: StepResult, quiet = false): void {
    state = result.state;
    let message: string | null = null;
    for (const command of result.commands) message = applyCommand(command) ?? message;
    syncPage();
    if (quiet && result.hints.length === 0) return;
    const lastHint = result.hints[result.hints.length - 1];
    const text = statusText(state, lastHint ? lastHint.code : null, message);
    if (deps.statusLine.textContent !== text) deps.statusLine.textContent = text;
  }

  const feed = (event: ToolEvent, quiet = false): void => run(step(state, event), quiet);

  // --- pointer

  const onPointerDown = (event: PointerLike): void => {
    deps.editor().ensureSize?.();
    cursorVisible = false;
    const screen = local(event);
    const alone = pointers.size === 0;
    const record: PointerRecord = { start: screen, owned: false, moved: false };
    pointers.set(event.pointerId, record);
    if (!alone) {
      // A second finger: a pinch. No tool action; a drag in progress is cancelled.
      for (const other of pointers.values()) other.owned = true;
      if (state.drag) feed({ type: "key", key: "Escape" });
      return;
    }
    const pans = event.button === MIDDLE_BUTTON || (event.button === LEFT_BUTTON && spaceHeld);
    if (pans || event.button !== LEFT_BUTTON) {
      record.owned = true;
      return;
    }
    refreshRadius();
    const editor = deps.editor();
    if (state.tool !== "select") {
      editor.setPrimaryDragPans(false);
      return;
    }
    const world = toWorld(screen);
    const hit = hitTest(state.doc, world, state.options.radiusWorld);
    feed({ type: "pointerDown", point: world });
    // A press that takes hold of nothing pans: open ground, and a ground
    // shape too (the ground may cover the whole map) unless the press took
    // hold of the selected shape or one of its corners.
    const onEmptyGround = state.drag === null && (hit === null || hit.type === "ground");
    editor.setPrimaryDragPans(onEmptyGround);
    record.owned = onEmptyGround;
    if (state.drag) canvas.setPointerCapture(event.pointerId);
  };

  const onPointerMove = (event: PointerLike): void => {
    const record = pointers.get(event.pointerId);
    if (record?.owned === true) return;
    const screen = local(event);
    if (record !== undefined && screenGap(record.start, screen) > TAP_SLOP_PX) record.moved = true;
    cursorVisible = false;
    refreshRadius();
    feed({ type: "pointerMove", point: toWorld(screen) }, true);
  };

  const finishPointer = (event: PointerLike): PointerRecord | undefined => {
    const record = pointers.get(event.pointerId);
    pointers.delete(event.pointerId);
    try {
      canvas.releasePointerCapture(event.pointerId);
    } catch {
      // The pointer was not captured; nothing to release.
    }
    return record;
  };

  const onPointerUp = (event: PointerLike): void => {
    const record = finishPointer(event);
    if (record === undefined || record.owned) return;
    if (state.tool === "select") {
      const up = local(event);
      feed({ type: "pointerUp", point: toWorld(up) });
      // A second tap on the same spot is a double click: on a side of the
      // selected shape it adds a corner.
      if (record.moved) {
        lastTap = null;
        return;
      }
      const when = event.timeStamp ?? 0;
      if (lastTap !== null && when - lastTap.at <= DOUBLE_TAP_MS && screenGap(lastTap.screen, up) <= RADIUS_PX) {
        lastTap = null;
        refreshRadius();
        feed({ type: "doubleClick", point: toWorld(up) });
      } else {
        lastTap = { at: when, screen: up };
      }
      return;
    }
    if (record.moved) return;
    const screen = local(event);
    refreshRadius();
    const world = toWorld(screen);
    const at = event.timeStamp ?? 0;
    const again = lastTap !== null && at - lastTap.at <= DOUBLE_TAP_MS && screenGap(lastTap.screen, screen) <= RADIUS_PX;
    if (again) {
      lastTap = null;
      feed({ type: "doubleClick", point: world });
    } else {
      lastTap = { at, screen };
      feed({ type: "pointerDown", point: world });
    }
  };

  const onPointerCancel = (event: PointerLike): void => {
    finishPointer(event);
    if (state.drag) feed({ type: "key", key: "Escape" });
  };

  // --- keyboard

  /** Tab leaves the canvas at the end of the list, so the keyboard is never trapped. */
  const tabStays = (backwards: boolean): boolean => {
    const sel = state.selection;
    const items = tabList(state.doc, sel);
    if (state.tool !== "select" || items.length === 0) return false;
    if (sel === null) return !backwards;
    const at = tabIndexOf(items, sel);
    return backwards ? at > 0 : at >= 0 && at < items.length - 1;
  };

  const onKeyDown = (event: KeyLike): void => {
    if (event.key === " ") spaceHeld = true;
    if (event.altKey === true) return;
    const input: KeyInput = {
      key: event.key,
      ctrl: event.ctrlKey === true,
      shift: event.shiftKey === true,
      meta: event.metaKey === true,
    };
    const action = actionFor(input);
    // The editor view handles the zoom keys itself.
    if (action === null || action.type === "zoom") return;
    if (action.type === "next" && !tabStays(action.backwards)) return;
    event.preventDefault();
    if (action.type === "arrow" || action.type === "point") cursorVisible = true;
    refreshRadius();
    feed({ type: "key", ...input });
  };

  const onKeyUp = (event: KeyLike): void => {
    if (event.key === " ") spaceHeld = false;
  };

  const onBlur = (): void => {
    spaceHeld = false;
    pointers.clear();
    lastTap = null;
    if (state.drag) feed({ type: "key", key: "Escape" });
  };

  const listeners: Array<[string, (event: never) => void]> = [
    ["pointerdown", onPointerDown],
    ["pointermove", onPointerMove],
    ["pointerup", onPointerUp],
    ["pointercancel", onPointerCancel],
    ["keydown", onKeyDown],
    ["keyup", onKeyUp],
    ["blur", onBlur],
  ];
  for (const [type, fn] of listeners) canvas.addEventListener(type, fn);

  // --- buttons

  const buttonListeners: Array<[ButtonLike, () => void]> = [];
  const onClick = (button: ButtonLike, fn: () => void): void => {
    button.addEventListener("click", fn);
    buttonListeners.push([button, fn]);
  };
  for (const [tool, button] of Object.entries(deps.toolButtons) as Array<[ToolId, ButtonLike]>) {
    onClick(button, () => {
      feed({ type: "choose", choice: { tool } });
      canvas.focus?.();
    });
  }
  onClick(deps.undoButton, () => run({ state, commands: [{ type: "undo" }], hints: [] }));
  onClick(deps.redoButton, () => run({ state, commands: [{ type: "redo" }], hints: [] }));
  if (deps.helpButton) onClick(deps.helpButton, () => run({ state, commands: [{ type: "help" }], hints: [] }));

  // Buttons and the hint show their state before the first event.
  if (deps.toolHint !== undefined) deps.toolHint.textContent = toolHints[state.tool];
  deps.undoButton.disabled = true;
  deps.redoButton.disabled = true;
  for (const [tool, button] of Object.entries(deps.toolButtons) as Array<[ToolId, ButtonLike]>) {
    button.disabled = !WIRED_TOOLS.includes(tool);
    button.hidden = !WIRED_TOOLS.includes(tool);
    button.setAttribute("aria-pressed", String(tool === state.tool));
  }

  return {
    get state(): ToolState {
      return state;
    },
    history,
    commit(doc: Document, options?: CommitOptions): boolean {
      if (!history.push(doc)) return false;
      const base = options?.clearSelection === true ? { ...state, selection: null } : state;
      state = withDocument(base, doc);
      if (options?.fit === true) {
        state = { ...state, cursor: { x: doc.size.width / 2, y: doc.size.height / 2 } };
        const editor = deps.editor();
        editor.view.camera.fit(doc.size);
        editor.view.cameraChanged();
      }
      syncPage();
      return true;
    },
    select(ref: ItemRef | null): void {
      run({ state: { ...state, selection: ref }, commands: [], hints: [] });
    },
    choose(choice: Choice): void {
      feed({ type: "choose", choice }, true);
    },
    addPlace(at: Pt, name: string, category: string): void {
      feed({ type: "addPlace", at, name, category });
    },
    destroy(): void {
      for (const [type, fn] of listeners) canvas.removeEventListener(type, fn);
      for (const [button, fn] of buttonListeners) button.removeEventListener("click", fn);
    },
  };
}
