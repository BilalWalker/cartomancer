// Planning a save: runs the Check, refuses on a kit error, otherwise gives the
// file name and the text. The download itself belongs to the page. Pure code.

import { runCheck } from "./check.js";
import type { CheckEngine } from "./check.js";
import { documentToText } from "./serialize.js";
import type { Document, Problem } from "./types.js";

export const DEFAULT_FILE_NAME = "map.map.json";

const FILE_SUFFIX = ".map.json";
/** Characters a file name may not hold on common systems. */
const BAD_NAME_CHARS = /[\\/:*?\x22<>|\u0000-\u001f]/g;
const MAX_NAME_CHARS = 100;

/**
 * The file name to download as. An empty name gives the default; characters
 * that systems refuse are dropped; a name that does not end in `.json` gets
 * `.map.json`.
 */
export function cleanFileName(text: string): string {
  const name = text.replace(BAD_NAME_CHARS, "").trim().slice(0, MAX_NAME_CHARS).trim();
  const base = name.replace(/^\.+/, "");
  if (base === "") return DEFAULT_FILE_NAME;
  return /\.json$/i.test(base) ? base : `${base}${FILE_SUFFIX}`;
}

export type SavePlan =
  | { ok: true; fileName: string; text: string; problems: Problem[] }
  | { ok: false; fix: Problem; problems: Problem[] };

/** The first kit error is the Problem to fix; with none, the file is written. */
export function planSave(doc: Document, makeEngine: () => CheckEngine, nameText: string): SavePlan {
  const problems = runCheck(doc, makeEngine);
  const fix = problems.find((p) => p.code === "kit-error");
  if (fix !== undefined) return { ok: false, fix, problems };
  return { ok: true, fileName: cleanFileName(nameText), text: documentToText(doc), problems };
}
