// "My buildings": the designs a user saves, kept in the browser's storage
// under one key. Every design read back passes `checkDesign`; one that does
// not is left out, so a damaged list never breaks the page.

import type { AutosaveStorage } from "./autosave.js";
import { checkDesign } from "./designs.js";
import type { BuildingDesign } from "./designs.js";

/** The storage key of the list. */
export const MY_BUILDINGS_KEY = "cartomancer-maker.buildings.v1";

/** At most this many designs are kept; saving one more drops the oldest. */
export const MAX_MY_BUILDINGS = 30;

/** The saved designs, oldest first; an empty list when there is none or the storage cannot be read. */
export function loadMyBuildings(storage: AutosaveStorage): BuildingDesign[] {
  let text: string | null;
  try {
    text = storage.getItem(MY_BUILDINGS_KEY);
  } catch {
    return [];
  }
  if (text === null) return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return [];
  }
  if (!Array.isArray(parsed)) return [];
  const kept: BuildingDesign[] = [];
  for (const entry of parsed) {
    const design = checkDesign(entry);
    if (design !== undefined) kept.push(design);
  }
  return kept.slice(-MAX_MY_BUILDINGS);
}

/** Writes the list; false when the storage refuses it (full, switched off). */
export function saveMyBuildings(storage: AutosaveStorage, list: readonly BuildingDesign[]): boolean {
  try {
    storage.setItem(MY_BUILDINGS_KEY, JSON.stringify(list.slice(-MAX_MY_BUILDINGS)));
    return true;
  } catch {
    return false;
  }
}

/**
 * The list with a design added, or put in the place of a saved one of the
 * same name; the oldest is dropped past `MAX_MY_BUILDINGS`.
 */
export function withDesign(list: readonly BuildingDesign[], design: BuildingDesign): BuildingDesign[] {
  const at = list.findIndex((d) => d.name === design.name);
  if (at >= 0) return list.map((d, i) => (i === at ? design : d));
  return [...list, design].slice(-MAX_MY_BUILDINGS);
}
