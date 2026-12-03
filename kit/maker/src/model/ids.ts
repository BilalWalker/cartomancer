// Id generation. Ids are unique within their list; imported files may use
// any id, so the counters only suggest a number and `nextId` loops while
// the id already exists.

import type { Counters, Document, ListKind } from "./types.js";

const PREFIX: Record<ListKind, string> = {
  node: "n",
  road: "r",
  place: "p",
  area: "a",
  prop: "x",
};

type Lists = Pick<Document, "nodes" | "roads" | "places" | "blockedAreas" | "props">;

function idsOf(doc: Lists, kind: ListKind): string[] {
  switch (kind) {
    case "node":
      return doc.nodes.map((i) => i.id);
    case "road":
      return doc.roads.map((i) => i.id);
    case "place":
      return doc.places.map((i) => i.id);
    case "area":
      return doc.blockedAreas.map((i) => i.id);
    case "prop":
      return doc.props.map((i) => i.id);
  }
}

/**
 * The largest number an id is counted from. A map file may use any id, also
 * one of the maker's own form with more digits than a number holds exactly
 * ("n99999999999999999999999"). Above 2^53 adding 1 no longer changes a
 * number, so a counter there would give the same id for ever.
 */
export const MAX_ID_NUMBER = 999_999_999_999_999;

/** True for a whole number from 1 to `MAX_ID_NUMBER`: one an id can be counted from. */
export function isIdNumber(n: number): boolean {
  return Number.isInteger(n) && n >= 1 && n <= MAX_ID_NUMBER;
}

/** Where a counter says to start: its whole part, or 1 when that is not a number to count from. */
function startOf(counter: number): number {
  const n = Math.floor(counter);
  return isIdNumber(n) ? n : 1;
}

/** A new id for `kind` that no item of that list has, and the advanced counters. */
export function nextId(doc: Document, kind: ListKind): { id: string; counters: Counters } {
  const taken = new Set(idsOf(doc, kind));
  let n = startOf(doc.counters[kind]);
  while (taken.has(PREFIX[kind] + n)) n++;
  return { id: PREFIX[kind] + n, counters: { ...doc.counters, [kind]: n + 1 } };
}

/** The number of a generated Building's id (`bld-<k>-<i>`) when it is one to count from. */
export function buildingNumberOf(id: string): number | undefined {
  const m = /^bld-(\d+)-\d+$/.exec(id);
  if (m === null) return undefined;
  const k = Number(m[1]);
  return isIdNumber(k) ? k : undefined;
}

/** The number k for a new Building (ids `bld-<k>-<i>`) that no Prop already uses. */
export function nextBuildingNumber(doc: Document): { k: number; counters: Counters } {
  const used = new Set<number>();
  for (const p of doc.props) {
    const k = buildingNumberOf(p.id);
    if (k !== undefined) used.add(k);
  }
  let k = startOf(doc.counters.building);
  while (used.has(k)) k++;
  return { k, counters: { ...doc.counters, building: k + 1 } };
}

/** One above the largest number to count from in any id of the pattern's form; 1 when there is none. */
function above(ids: string[], pattern: RegExp): number {
  let max = 0;
  for (const id of ids) {
    const m = pattern.exec(id);
    if (m === null) continue;
    const n = Number(m[1]);
    if (isIdNumber(n) && n > max) max = n;
  }
  return max + 1;
}

/** Counters that start above the largest number in any id of the usual form. */
export function countersFromDocument(doc: Lists): Counters {
  const num = (kind: ListKind): number => above(idsOf(doc, kind), new RegExp(`^${PREFIX[kind]}(\\d+)$`));
  return {
    node: num("node"),
    road: num("road"),
    place: num("place"),
    area: num("area"),
    prop: num("prop"),
    building: above(
      doc.props.map((p) => p.id),
      /^bld-(\d+)-\d+$/,
    ),
  };
}
