// The Autosave on the page: writes 1000 ms after the last change, says what
// was found on opening, shows the "last saved" line and the not-kept note,
// and asks before "Start over". The clock, the storage and the Scheduler are
// given in.

import { load, save } from "../model/autosave.js";
import type { AutosaveStorage } from "../model/autosave.js";
import { Debouncer } from "../model/debounce.js";
import type { Scheduler } from "../model/debounce.js";
import type { Document } from "../model/types.js";
import { autosaveText } from "../voice.js";
import type { BoxLike, ButtonLike, KeyEventLike, NoteLike, TextLike } from "./dom-like.js";

/** Pause with no change before the Autosave is written, in milliseconds. */
export const AUTOSAVE_DELAY_MS = 1000;

/** What was found when the page opened. */
export type OpenOutcome =
  | { kind: "none" }
  | { kind: "restored"; doc: Document; savedAtMs: number }
  | { kind: "unreadable" | "unknown-version"; message: string };

/** Reads the kept map for the start of the page. Never throws. */
export function readKept(storage: AutosaveStorage, engine: Parameters<typeof load>[1]): OpenOutcome {
  const result = load(storage, engine);
  if ("doc" in result) return { kind: "restored", doc: result.doc, savedAtMs: result.savedAtMs };
  if ("none" in result) return { kind: "none" };
  return { kind: result.error, message: result.message };
}

export interface AutosaveStatus {
  available: true;
  /** When the last write succeeded (ms), or null. */
  savedAtMs: number | null;
  /** A change is waiting to be written. */
  pending: boolean;
  /** The last write was refused by the browser. */
  refused: boolean;
  /** What was found on opening. */
  opened: OpenOutcome["kind"];
}

export interface AutosaveDeps {
  scheduler: Scheduler;
  storage: AutosaveStorage;
  now: () => number;
  /** Time of day as the person reads it. */
  clock: (ms: number) => string;
  opened: OpenOutcome;
  /** Says what was found on opening (hidden when nothing was). */
  openNote: NoteLike;
  /** Leaves the kept map and starts with an empty one; hidden unless a map was restored. */
  ignoreButton: ButtonLike & { hidden: boolean };
  /** The "last saved" line. */
  savedLine: NoteLike;
  /** The not-kept note. */
  refusedLine: NoteLike;
  startOverButton: ButtonLike;
  startOverBox: BoxLike;
  startOverQuestion: NoteLike;
  startOverYes: ButtonLike & { focus?(): void };
  startOverCancel: ButtonLike & { focus?(): void };
  statusLine: TextLike;
  getDocument: () => Document;
  /** Replaces the Document with an empty one of the same size, as one History step. */
  startOver: () => void;
  /** Replaces the Document with an empty one of the default size, as one History step. */
  ignore: () => void;
}

export interface AutosavePanel {
  /** The Document changed: write after the pause. */
  documentChanged(doc: Document): void;
  /** Writes a waiting change now (the page is being left). */
  flush(): void;
  status(): AutosaveStatus;
}

export function mountAutosavePanel(deps: AutosaveDeps): AutosavePanel {
  let savedAtMs: number | null = null;
  let refused = false;

  const write = (doc: Document): void => {
    const at = deps.now();
    const result = save(deps.storage, doc, at);
    if ("error" in result) {
      refused = true;
      deps.refusedLine.textContent = result.message;
      deps.refusedLine.hidden = false;
      return;
    }
    refused = false;
    deps.refusedLine.textContent = "";
    deps.refusedLine.hidden = true;
    showSaved(at);
  };

  const showSaved = (at: number): void => {
    savedAtMs = at;
    deps.savedLine.textContent = autosaveText.lastSaved(deps.clock(at));
    deps.savedLine.hidden = false;
  };

  const debouncer = new Debouncer<Document>(deps.scheduler, write, AUTOSAVE_DELAY_MS);

  // --- what was found on opening
  const hideOpenNote = (): void => {
    deps.openNote.textContent = "";
    deps.openNote.hidden = true;
    deps.ignoreButton.hidden = true;
  };
  deps.refusedLine.hidden = true;
  deps.savedLine.hidden = true;
  const opened = deps.opened;
  if (opened.kind === "restored") {
    deps.openNote.textContent = autosaveText.restored;
    deps.openNote.hidden = false;
    deps.ignoreButton.hidden = false;
    showSaved(opened.savedAtMs);
  } else if (opened.kind === "none") {
    hideOpenNote();
  } else {
    deps.openNote.textContent = opened.message;
    deps.openNote.hidden = false;
    deps.ignoreButton.hidden = true;
  }
  deps.ignoreButton.addEventListener("click", () => {
    hideOpenNote();
    deps.ignore();
    deps.statusLine.textContent = autosaveText.ignored;
  });

  // --- Start over
  let asking = false;
  const closeDialog = (): void => {
    asking = false;
    deps.startOverBox.hidden = true;
    deps.startOverButton.setAttribute("aria-expanded", "false");
  };
  deps.startOverBox.hidden = true;
  deps.startOverButton.setAttribute("aria-expanded", "false");
  deps.startOverButton.addEventListener("click", () => {
    const doc = deps.getDocument();
    deps.startOverQuestion.textContent = autosaveText.startOverQuestion({
      roads: doc.roads.length,
      places: doc.places.length,
      areas: doc.blockedAreas.length,
      props: doc.props.length,
    });
    asking = true;
    deps.startOverBox.hidden = false;
    deps.startOverButton.setAttribute("aria-expanded", "true");
    deps.startOverCancel.focus?.();
  });
  const cancel = (): void => {
    if (!asking) return;
    closeDialog();
    deps.statusLine.textContent = autosaveText.startOverCancelled;
  };
  deps.startOverCancel.addEventListener("click", cancel);
  deps.startOverBox.addEventListener("keydown", (event: KeyEventLike) => {
    if (event.key === "Escape") cancel();
  });
  deps.startOverYes.addEventListener("click", () => {
    if (!asking) return;
    closeDialog();
    deps.startOver();
    deps.statusLine.textContent = autosaveText.startedOver;
  });

  return {
    documentChanged(doc: Document): void {
      if (!deps.ignoreButton.hidden) deps.ignoreButton.hidden = true;
      debouncer.schedule(doc);
    },
    flush(): void {
      if (!debouncer.pending) return;
      const doc = deps.getDocument();
      debouncer.cancel();
      write(doc);
    },
    status(): AutosaveStatus {
      return { available: true, savedAtMs, pending: debouncer.pending, refused, opened: opened.kind };
    },
  };
}
