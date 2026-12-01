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

/** A new id for `kind` that no item of that list has, and the advanced counters. */
export function nextId(doc: Document, kind: ListKind): { id: string; counters: Counters } {
  const taken = new Set(idsOf(doc, kind));
  let n = Math.max(1, Math.floor(doc.counters[kind]));
  while (taken.has(PREFIX[kind] + n)) n++;
  return { id: PREFIX[kind] + n, counters: { ...doc.counters, [kind]: n + 1 } };
}

/** The number k for a new Building (ids `bld-<k>-<i>`) that no Prop already uses. */
export function nextBuildingNumber(doc: Document): { k: number; counters: Counters } {
  const used = new Set<number>();
  for (const p of doc.props) {
    const m = /^bld-(\d+)-\d+$/.exec(p.id);
    if (m) used.add(Number(m[1]));
  }
  let k = Math.max(1, Math.floor(doc.counters.building));
  while (used.has(k)) k++;
  return { k, counters: { ...doc.counters, building: k + 1 } };
}

function above(ids: string[], pattern: RegExp): number {
  let max = 0;
  for (const id of ids) {
    const m = pattern.exec(id);
    if (m) max = Math.max(max, Number(m[1]));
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
