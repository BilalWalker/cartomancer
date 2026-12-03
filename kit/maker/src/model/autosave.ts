// The Autosave: the Document kept in browser storage between visits, and
// "Start over". Pure code: the storage and the time of saving are given in,
// and the words are in the voice file.

import type { Engine } from "@kit/index.js";
import { autosaveText } from "../voice.js";
import { blankDocument } from "./blank.js";
import type { History } from "./history.js";
import { documentToText, textToDocument } from "./serialize.js";
import type { Document, WorkAreaSize } from "./types.js";

/** The one key the Autosave lives under. */
export const AUTOSAVE_KEY = "cartomancer-maker.autosave.v1";
export const AUTOSAVE_KIND = "cartomancer-maker-autosave";
export const AUTOSAVE_VERSION = 1;

/** What the maker needs of the browser's key-value storage. */
export interface AutosaveStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

/**
 * A refused write of more characters than this is put down to the size of
 * the map: browsers keep about five million characters for a page, and less
 * when other things are kept too.
 */
export const LARGE_AUTOSAVE_CHARS = 1_000_000;

export type SaveResult = { ok: true } | { error: "storage-refused" | "too-large"; message: string };

export type LoadResult =
  | { doc: Document; savedAtMs: number }
  | { none: true }
  | { error: "unreadable" | "unknown-version"; message: string };

/**
 * Writes the Document. A refused write is returned, never thrown; when the
 * map is large, the message says that its size is the reason.
 */
export function save(storage: AutosaveStorage, doc: Document, nowMs: number): SaveResult {
  let chars = 0;
  try {
    const value = JSON.stringify({
      kind: AUTOSAVE_KIND,
      version: AUTOSAVE_VERSION,
      savedAtMs: nowMs,
      size: { width: doc.size.width, height: doc.size.height },
      mapText: documentToText(doc),
    });
    chars = value.length;
    storage.setItem(AUTOSAVE_KEY, value);
    return { ok: true };
  } catch {
    if (chars > LARGE_AUTOSAVE_CHARS) return { error: "too-large", message: autosaveText.tooLarge(chars) };
    return { error: "storage-refused", message: autosaveText.refused };
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function validSize(value: unknown): value is WorkAreaSize {
  return (
    isRecord(value) &&
    typeof value["width"] === "number" &&
    typeof value["height"] === "number" &&
    Number.isFinite(value["width"]) &&
    Number.isFinite(value["height"]) &&
    value["width"] > 0 &&
    value["height"] > 0
  );
}

const unreadable: LoadResult = { error: "unreadable", message: autosaveText.unreadable };

/**
 * Reads the kept Document. Whatever is in storage, this never throws and
 * never changes the stored value. The Engine is given in to read the map text.
 */
export function load(storage: AutosaveStorage, engine: Pick<Engine, "loadMap" | "getMap">): LoadResult {
  try {
    const text = storage.getItem(AUTOSAVE_KEY);
    if (text === null || text === undefined) return { none: true };
    let raw: unknown;
    try {
      raw = JSON.parse(text);
    } catch {
      return unreadable;
    }
    if (!isRecord(raw) || raw["kind"] !== AUTOSAVE_KIND) return unreadable;
    if (raw["version"] !== AUTOSAVE_VERSION) {
      return { error: "unknown-version", message: autosaveText.unknownVersion };
    }
    const savedAtMs = raw["savedAtMs"];
    const size = raw["size"];
    const mapText = raw["mapText"];
    if (typeof savedAtMs !== "number" || !Number.isFinite(savedAtMs)) return unreadable;
    if (!validSize(size) || typeof mapText !== "string") return unreadable;
    const result = textToDocument(mapText, engine);
    if ("error" in result) return unreadable;
    return { doc: { ...result.doc, size: { width: size.width, height: size.height } }, savedAtMs };
  } catch {
    return unreadable;
  }
}

/**
 * "Start over": an empty Document of the same Work_Area_Size, as one History
 * step, so undo brings the old map back.
 */
export function startOver(history: History<Document>): Document {
  history.push(blankDocument(history.present.size));
  return history.present;
}
