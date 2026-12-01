// What the Details panel shows and accepts for a Road. Pure code.

import type { RoadKind } from "@kit/index.js";
import { isValidWidth } from "./edit.js";
import type { Document, ItemRef } from "./types.js";

/** The four kinds of road, in the order the panel lists them. */
export const ROAD_KINDS: readonly RoadKind[] = ["main", "side", "footpath", "corridor"];

export interface RoadFormValues {
  id: string;
  kind: RoadKind;
  width: number;
  oneWay: boolean;
}

/** The fields of the selected Road, or null when the selection is not a Road that exists. */
export function roadFormValues(doc: Document, selection: ItemRef | null): RoadFormValues | null {
  if (selection === null || selection.type !== "road") return null;
  const road = doc.roads.find((r) => r.id === selection.id);
  if (road === undefined) return null;
  return { id: road.id, kind: road.kind, width: road.width, oneWay: road.oneWay === true };
}

/** The width typed by the user: a number above 0, or null. */
export function parseWidthText(text: string): number | null {
  const trimmed = text.trim();
  if (!/^\d+(\.\d+)?$/.test(trimmed)) return null;
  const value = Number(trimmed);
  return isValidWidth(value) ? value : null;
}

export function isRoadKind(text: string): text is RoadKind {
  return (ROAD_KINDS as readonly string[]).includes(text);
}
