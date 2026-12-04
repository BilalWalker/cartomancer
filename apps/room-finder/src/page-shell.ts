// Fills the static landmarks of index.html with text from the voice layer.
// Pure of globals: the caller passes the document.
import {
  aboutSummary,
  cannotLocateLine,
  homeLinkLabel,
  closedPassageLine,
  helpText,
  inventedLine,
  mapAlternative,
  mapName,
  oneFloorLine,
  pageTitle,
  regionLabel,
} from "./voice.js";

export interface ShellElement {
  textContent: string | null;
  hidden?: boolean;
  setAttribute?(name: string, value: string): void;
}

export interface ShellDocument {
  title: string;
  getElementById(id: string): ShellElement | null;
}

/** Element ids of the landmarks in index.html. */
export const SHELL_IDS = {
  title: "page-title",
  home: "home-link",
  aboutSummary: "about-summary",
  oneFloor: "one-floor-line",
  cannotLocate: "cannot-locate-line",
  closedPassage: "closed-passage-line",
  invented: "invented-line",
  helpText: "help-text",
  mapAlternative: "map-alternative",
  error: "page-error",
} as const;

/** The regions that get an accessible name, with their element ids. */
export const REGION_IDS = {
  choosers: "choosers",
  steps: "step-list-region",
  map: "map-region",
} as const;

/** The canvas id. */
export const CANVAS_ID = "map-canvas";

export function fillShell(doc: ShellDocument): void {
  doc.title = pageTitle();
  const set = (id: string, text: string): void => {
    const el = doc.getElementById(id);
    if (el) el.textContent = text;
  };
  set(SHELL_IDS.title, pageTitle());
  set(SHELL_IDS.home, homeLinkLabel());
  set(SHELL_IDS.aboutSummary, aboutSummary());
  set(SHELL_IDS.oneFloor, oneFloorLine());
  set(SHELL_IDS.cannotLocate, cannotLocateLine());
  set(SHELL_IDS.closedPassage, closedPassageLine());
  set(SHELL_IDS.invented, inventedLine());
  set(SHELL_IDS.helpText, helpText());
  set(SHELL_IDS.mapAlternative, mapAlternative());
  for (const region of Object.keys(REGION_IDS) as (keyof typeof REGION_IDS)[]) {
    doc.getElementById(REGION_IDS[region])?.setAttribute?.("aria-label", regionLabel(region));
  }
  describeMapCanvas(doc);
}

/**
 * Give the canvas its accessible name and point its description at the text
 * alternative (which names the Step_List) and at the help text with the keys.
 * The kit sets its own name when the view is mounted, so the page calls this
 * again after the mount.
 */
export function describeMapCanvas(doc: ShellDocument): void {
  const canvas = doc.getElementById(CANVAS_ID);
  canvas?.setAttribute?.("aria-label", mapName());
  canvas?.setAttribute?.("aria-describedby", `${SHELL_IDS.mapAlternative} ${SHELL_IDS.helpText}`);
}

/** Take the message out of the alert landmark again. */
export function clearPageError(doc: ShellDocument): void {
  const el = doc.getElementById(SHELL_IDS.error);
  if (!el) return;
  el.textContent = "";
  el.hidden = true;
}

/** Show a plain message in the alert landmark. */
export function showPageError(doc: ShellDocument, message: string): void {
  const el = doc.getElementById(SHELL_IDS.error);
  if (!el) return;
  el.textContent = message;
  el.hidden = false;
}
