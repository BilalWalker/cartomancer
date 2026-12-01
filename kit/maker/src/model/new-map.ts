// Checks for the "New map" dialog: the width and the height must each be a
// whole number from 100 to 4000. Pure code; the words are in the voice file.

import { blankDocument } from "./blank.js";
import type { Document, WorkAreaSize } from "./types.js";

export const MIN_MAP_SIZE = 100;
export const MAX_MAP_SIZE = 4000;

export type SizeField = "width" | "height";
export type SizeErrorCode = "empty" | "not-number" | "not-whole" | "out-of-range";

export interface SizeProblem {
  field: SizeField;
  code: SizeErrorCode;
}

export type SizeResult = { size: WorkAreaSize } | { problems: SizeProblem[] };

/** One field's text: the whole number, or the reason it is not one. */
export function parseSizeText(text: string): number | SizeErrorCode {
  const trimmed = text.trim();
  if (trimmed === "") return "empty";
  if (!/^[+-]?\d+(\.\d+)?$/.test(trimmed)) return "not-number";
  const value = Number(trimmed);
  if (!Number.isInteger(value)) return "not-whole";
  if (value < MIN_MAP_SIZE || value > MAX_MAP_SIZE) return "out-of-range";
  return value;
}

/** Both fields. Every wrong field is listed, width first. */
export function parseNewMapSize(widthText: string, heightText: string): SizeResult {
  const width = parseSizeText(widthText);
  const height = parseSizeText(heightText);
  const problems: SizeProblem[] = [];
  if (typeof width === "string") problems.push({ field: "width", code: width });
  if (typeof height === "string") problems.push({ field: "height", code: height });
  if (typeof width === "string" || typeof height === "string") return { problems };
  return { size: { width, height } };
}

/** An empty Document of the given size, with the style `{ colors: {}, lineStyles: {} }`. */
export function newDocument(size: WorkAreaSize): Document {
  return blankDocument(size);
}
