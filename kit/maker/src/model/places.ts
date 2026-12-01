// Place commands. Each takes a Document and returns a new one; the argument
// is never changed. A refused input gives an error code and the same
// Document, never a half-changed one.
//
// A name is 1 to 60 characters once the spaces around it are taken off, so
// a name of only spaces is empty. A category is any text of 1 to 30
// characters; `PLACE_CATEGORIES` are the ones the page offers.

import { nextId } from "./ids.js";
import { clampToSize } from "./snap.js";
import type { Document, PlaceData, Pt } from "./types.js";

export const MAX_NAME_LENGTH = 60;
export const MAX_CATEGORY_LENGTH = 30;

/** The categories the page offers; any other text of 1 to 30 characters is allowed too. */
export const PLACE_CATEGORIES: readonly string[] = ["shop", "home", "service", "room", "other"];

/** The category a new Place starts with in the dialog. */
export const DEFAULT_CATEGORY = "other";

export type PlaceErrorCode = "name-empty" | "name-long" | "category-empty" | "category-long" | "bad-number";

export type PlaceResult = { doc: Document; place?: PlaceData } | { doc: Document; error: PlaceErrorCode };

/** The name with the spaces around it taken off, or the reason it is refused. */
export function parsePlaceName(text: string): { name: string } | { error: "name-empty" | "name-long" } {
  const name = text.trim();
  if (name === "") return { error: "name-empty" };
  if (name.length > MAX_NAME_LENGTH) return { error: "name-long" };
  return { name };
}

/** The category with the spaces around it taken off, or the reason it is refused. */
export function parsePlaceCategory(text: string): { category: string } | { error: "category-empty" | "category-long" } {
  const category = text.trim();
  if (category === "") return { error: "category-empty" };
  if (category.length > MAX_CATEGORY_LENGTH) return { error: "category-long" };
  return { category };
}

/** Name and category together; the name is checked first. */
export function parsePlaceInput(
  nameText: string,
  categoryText: string,
): { name: string; category: string } | { error: PlaceErrorCode } {
  const name = parsePlaceName(nameText);
  if ("error" in name) return name;
  const category = parsePlaceCategory(categoryText);
  if ("error" in category) return category;
  return { name: name.name, category: category.category };
}

function isFinitePoint(p: Pt): boolean {
  return Number.isFinite(p.x) && Number.isFinite(p.y);
}

function refuse(doc: Document, error: PlaceErrorCode): PlaceResult {
  return { doc, error };
}

function replacePlace(doc: Document, id: string, change: Partial<PlaceData>): Document {
  return { ...doc, places: doc.places.map((p) => (p.id === id ? { ...p, ...change } : p)) };
}

/** Adds a Place at `at` (kept inside the Work_Area_Size). */
export function addPlace(doc: Document, at: Pt, nameText: string, categoryText: string): PlaceResult {
  const input = parsePlaceInput(nameText, categoryText);
  if ("error" in input) return refuse(doc, input.error);
  if (!isFinitePoint(at)) return refuse(doc, "bad-number");
  const { id, counters } = nextId(doc, "place");
  const point = clampToSize(at, doc.size);
  const place: PlaceData = { id, name: input.name, category: input.category, x: point.x, y: point.y };
  return { doc: { ...doc, places: [...doc.places, place], counters }, place };
}

/** Changes the name of a Place. The same name, or an unknown id, gives the same Document. */
export function renamePlace(doc: Document, placeId: string, nameText: string): PlaceResult {
  const parsed = parsePlaceName(nameText);
  if ("error" in parsed) return refuse(doc, parsed.error);
  const place = doc.places.find((p) => p.id === placeId);
  if (!place || place.name === parsed.name) return { doc };
  return { doc: replacePlace(doc, placeId, { name: parsed.name }) };
}

/** Changes the category of a Place. The same category, or an unknown id, gives the same Document. */
export function setPlaceCategory(doc: Document, placeId: string, categoryText: string): PlaceResult {
  const parsed = parsePlaceCategory(categoryText);
  if ("error" in parsed) return refuse(doc, parsed.error);
  const place = doc.places.find((p) => p.id === placeId);
  if (!place || place.category === parsed.category) return { doc };
  return { doc: replacePlace(doc, placeId, { category: parsed.category }) };
}

/** Moves a Place (kept inside the Work_Area_Size). Ids and the other fields stay. */
export function movePlace(doc: Document, placeId: string, to: Pt): PlaceResult {
  if (!isFinitePoint(to)) return refuse(doc, "bad-number");
  if (!doc.places.some((p) => p.id === placeId)) return { doc };
  const point = clampToSize(to, doc.size);
  return { doc: replacePlace(doc, placeId, { x: point.x, y: point.y }) };
}

/** Deletes a Place. An unknown id gives the same Document. */
export function deletePlace(doc: Document, placeId: string): PlaceResult {
  if (!doc.places.some((p) => p.id === placeId)) return { doc };
  return { doc: { ...doc, places: doc.places.filter((p) => p.id !== placeId) } };
}
