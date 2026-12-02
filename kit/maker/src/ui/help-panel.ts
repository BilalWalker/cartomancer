// The help panel and the first-visit hint. The panel opens from the Help
// button or `?`, closes with Escape or Close, and gives the focus back to
// where it was. Its text comes from the voice file; storage is given in.

import type { AutosaveStorage } from "../model/autosave.js";
import type { Document } from "../model/types.js";
import { firstVisitHint, helpPanelIntro, helpSections } from "../voice.js";
import type { BoxLike, KeyEventLike } from "./dom-like.js";

export interface FocusLike {
  focus(): void;
}

export interface HelpElement {
  textContent: string | null;
  append(...children: unknown[]): void;
}

export interface HelpDocument {
  createElement(tag: string): HelpElement;
}

export interface HelpBodyLike {
  replaceChildren(...children: unknown[]): void;
}

export interface HelpPanelDeps {
  box: BoxLike;
  body: HelpBodyLike;
  closeButton: BoxLike & Partial<FocusLike>;
  document: HelpDocument;
  /** The element that has the focus now. */
  activeElement: () => FocusLike | null;
  /** Used when the opener is gone or unknown. */
  fallbackFocus?: () => void;
}

export interface HelpPanel {
  open(): void;
  close(): void;
  readonly isOpen: boolean;
}

/** Builds the panel's content once, from the voice file. */
function render(deps: HelpPanelDeps): void {
  const make = (tag: string, text?: string): HelpElement => {
    const el = deps.document.createElement(tag);
    if (text !== undefined) el.textContent = text;
    return el;
  };
  const nodes: unknown[] = [make("p", helpPanelIntro)];
  for (const section of helpSections()) {
    const list = make("ul");
    for (const line of section.lines) list.append(make("li", line));
    nodes.push(make("h3", section.heading), list);
  }
  deps.body.replaceChildren(...nodes);
}

export function mountHelpPanel(deps: HelpPanelDeps): HelpPanel {
  let opener: FocusLike | null = null;
  let isOpen = false;

  const open = (): void => {
    if (isOpen) return;
    isOpen = true;
    opener = deps.activeElement();
    deps.box.hidden = false;
    deps.closeButton.focus?.();
  };

  const close = (): void => {
    if (!isOpen) return;
    isOpen = false;
    deps.box.hidden = true;
    const back = opener;
    opener = null;
    if (back !== null) back.focus();
    else deps.fallbackFocus?.();
  };

  render(deps);
  deps.closeButton.addEventListener("click", close);
  deps.box.addEventListener("keydown", (event: KeyEventLike) => {
    if (event.key === "Escape") close();
  });
  deps.box.hidden = true;
  return {
    open,
    close,
    get isOpen(): boolean {
      return isOpen;
    },
  };
}

/** The key under which the first visit is remembered. */
export const FIRST_VISIT_KEY = "cartomancer-maker.first-visit.v1";

function isEmpty(doc: Document): boolean {
  return (
    doc.nodes.length === 0 &&
    doc.roads.length === 0 &&
    doc.places.length === 0 &&
    doc.blockedAreas.length === 0 &&
    doc.props.length === 0
  );
}

export interface FirstVisitHint {
  /** True when the hint was shown (and so is now remembered as seen). */
  readonly shown: boolean;
}

/**
 * Writes the one-line hint into the status line when the page opens for the
 * first time with an empty Document. The next status text replaces it. The
 * visit is remembered at once, so the hint shows once. Storage that refuses a
 * write still shows it this time.
 */
export function mountFirstVisitHint(deps: {
  storage: AutosaveStorage;
  line: { textContent: string | null };
  document: Document;
}): FirstVisitHint {
  let seen: string | null = null;
  try {
    seen = deps.storage.getItem(FIRST_VISIT_KEY);
  } catch {
    seen = null;
  }
  const show = seen === null && isEmpty(deps.document);
  if (show) {
    try {
      deps.storage.setItem(FIRST_VISIT_KEY, "seen");
    } catch {
      // Not kept: the hint may show again next time.
    }
    deps.line.textContent = firstVisitHint;
  }
  return { shown: show };
}
