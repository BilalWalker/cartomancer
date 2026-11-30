// Fills the static landmarks of index.html with text from the voice layer.
// Pure of globals: the caller passes the document.
import { cannotLocateLine, oneFloorLine, pageTitle } from "./voice.js";

export interface ShellElement {
  textContent: string | null;
  hidden?: boolean;
}

export interface ShellDocument {
  title: string;
  getElementById(id: string): ShellElement | null;
}

/** Element ids of the landmarks in index.html. */
export const SHELL_IDS = {
  title: "page-title",
  oneFloor: "one-floor-line",
  cannotLocate: "cannot-locate-line",
  error: "page-error",
} as const;

export function fillShell(doc: ShellDocument): void {
  doc.title = pageTitle();
  const set = (id: string, text: string): void => {
    const el = doc.getElementById(id);
    if (el) el.textContent = text;
  };
  set(SHELL_IDS.title, pageTitle());
  set(SHELL_IDS.oneFloor, oneFloorLine());
  set(SHELL_IDS.cannotLocate, cannotLocateLine());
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
