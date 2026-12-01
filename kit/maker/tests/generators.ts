// Generators for small Documents and pointer positions. Small on purpose:
// at most 8 nodes, 10 roads, 2 places, so each property runs well under 1 s.

import fc from "fast-check";
import { countersFromDocument } from "../src/model/ids.js";
import type { Document, ListKind, Pt, RoadData, WorkAreaSize } from "../src/model/types.js";

export const SIZE: WorkAreaSize = { width: 800, height: 600 };

export function emptyDocument(size: WorkAreaSize = SIZE): Document {
  return {
    size,
    nodes: [],
    roads: [],
    places: [],
    blockedAreas: [],
    props: [],
    style: { colors: {}, lineStyles: {} },
    counters: { node: 1, road: 1, place: 1, area: 1, prop: 1, building: 1 },
  };
}

const coord = fc.record({ x: fc.integer({ min: 0, max: SIZE.width }), y: fc.integer({ min: 0, max: SIZE.height }) });

/** A small Document with ids of the usual form (n1, r1, p1). */
export const smallDocument: fc.Arbitrary<Document> = fc
  .uniqueArray(coord, { maxLength: 8, selector: (p) => `${p.x},${p.y}` })
  .chain((pts) => {
    const pairs =
      pts.length < 2
        ? fc.constant([] as [number, number][])
        : fc.uniqueArray(
            fc
              .tuple(fc.integer({ min: 0, max: pts.length - 1 }), fc.integer({ min: 0, max: pts.length - 1 }))
              .filter(([a, b]) => a !== b),
            { maxLength: 10, selector: ([a, b]) => `${a}-${b}` },
          );
    return fc
      .tuple(pairs, fc.array(coord, { maxLength: 2 }))
      .map(([pr, placePts]): Document => {
        const doc = emptyDocument();
        doc.nodes = pts.map((p, i) => ({ id: `n${i + 1}`, x: p.x, y: p.y }));
        doc.roads = pr.map(
          ([a, b], i): RoadData => ({
            id: `r${i + 1}`,
            fromNodeId: `n${a + 1}`,
            toNodeId: `n${b + 1}`,
            width: 8,
            kind: "side",
          }),
        );
        doc.places = placePts.map((p, i) => ({ id: `p${i + 1}`, name: `Place ${i + 1}`, category: "shop", x: p.x, y: p.y }));
        doc.counters = countersFromDocument(doc);
        return doc;
      });
  });

const ODD_IDS = ["n0", "n-3", "x", "007", "n1e3", "r 5", "", "bld-2-1", "N4", "n01", "p99999"];

function oddIdList(prefix: string): fc.Arbitrary<string[]> {
  return fc.uniqueArray(
    fc.oneof(fc.constantFrom(...ODD_IDS), fc.integer({ min: 1, max: 12 }).map((i) => `${prefix}${i}`)),
    { maxLength: 6 },
  );
}

/**
 * A Document whose ids are in any form (as after importing a file made
 * elsewhere), with counters either derived from the ids or stale (all 1).
 * Roads refer to no real nodes: only ids matter for the id properties.
 */
export const oddIdDocument: fc.Arbitrary<Document> = fc
  .tuple(oddIdList("n"), oddIdList("r"), oddIdList("p"), oddIdList("a"), oddIdList("x"), fc.boolean())
  .map(([nodes, roads, places, areas, props, stale]): Document => {
    const doc = emptyDocument();
    doc.nodes = nodes.map((id) => ({ id, x: 0, y: 0 }));
    doc.roads = roads.map((id) => ({ id, fromNodeId: "", toNodeId: "", width: 8, kind: "side" as const }));
    doc.places = places.map((id) => ({ id, name: "P", category: "c", x: 0, y: 0 }));
    doc.blockedAreas = areas.map((id) => ({
      id,
      kind: "wall" as const,
      polygon: [
        { x: 0, y: 0 },
        { x: 1, y: 0 },
        { x: 0, y: 1 },
      ],
    }));
    doc.props = props.map((id) => ({ id, kind: "tree", x: 0, y: 0, width: 1, height: 1, rotationDegrees: 0 }));
    if (!stale) doc.counters = countersFromDocument(doc);
    return doc;
  });

export const listKinds: fc.Arbitrary<ListKind> = fc.constantFrom<ListKind>("node", "road", "place", "area", "prop");

/** Adds a minimal item with the given id to the list of `kind`. */
export function withItem(doc: Document, kind: ListKind, id: string, counters = doc.counters): Document {
  const base = { ...doc, counters };
  switch (kind) {
    case "node":
      return { ...base, nodes: [...doc.nodes, { id, x: 0, y: 0 }] };
    case "road":
      return { ...base, roads: [...doc.roads, { id, fromNodeId: "", toNodeId: "", width: 8, kind: "side" }] };
    case "place":
      return { ...base, places: [...doc.places, { id, name: "P", category: "c", x: 0, y: 0 }] };
    case "area":
      return {
        ...base,
        blockedAreas: [
          ...doc.blockedAreas,
          {
            id,
            kind: "wall",
            polygon: [
              { x: 0, y: 0 },
              { x: 1, y: 0 },
              { x: 0, y: 1 },
            ],
          },
        ],
      };
    case "prop":
      return { ...base, props: [...doc.props, { id, kind: "tree", x: 0, y: 0, width: 1, height: 1, rotationDegrees: 0 }] };
  }
}

/** A pointer position: anywhere (a bit outside the area too), or near a node or road of `doc`. */
export function pointerFor(doc: Document): fc.Arbitrary<Pt> {
  const anywhere = fc.record({
    x: fc.double({ min: -20, max: SIZE.width + 20, noNaN: true }),
    y: fc.double({ min: -20, max: SIZE.height + 20, noNaN: true }),
  });
  const offset = fc.record({ dx: fc.double({ min: -15, max: 15, noNaN: true }), dy: fc.double({ min: -15, max: 15, noNaN: true }) });
  const anchors: Pt[] = [...doc.nodes];
  for (const r of doc.roads) {
    const a = doc.nodes.find((n) => n.id === r.fromNodeId);
    const b = doc.nodes.find((n) => n.id === r.toNodeId);
    if (a && b) anchors.push({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
  }
  if (anchors.length === 0) return anywhere;
  const near = fc
    .tuple(fc.constantFrom(...anchors), offset)
    .map(([p, o]): Pt => ({ x: p.x + o.dx, y: p.y + o.dy }));
  return fc.oneof(anywhere, near);
}

const rect = fc
  .tuple(
    fc.integer({ min: 0, max: SIZE.width - 60 }),
    fc.integer({ min: 0, max: SIZE.height - 60 }),
    fc.integer({ min: 20, max: 60 }),
    fc.integer({ min: 20, max: 60 }),
  )
  .map(([x, y, w, h]): Pt[] => [
    { x, y },
    { x: x + w, y },
    { x: x + w, y: y + h },
    { x, y: y + h },
  ]);

/**
 * A small Document for the Check: up to 10 roads (some one-way), up to 5
 * places with names from a short list, up to 2 blocked areas. Always loads.
 */
export const checkDocument: fc.Arbitrary<Document> = fc
  .tuple(
    smallDocument,
    fc.array(fc.boolean(), { minLength: 10, maxLength: 10 }),
    fc.array(fc.tuple(coord, fc.constantFrom("A", "B", "C", "D", "E")), { maxLength: 5 }),
    fc.array(rect, { maxLength: 2 }),
  )
  .map(([base, oneWays, placeSpecs, areas]): Document => {
    const doc: Document = {
      ...base,
      roads: base.roads.map((r, i) => (oneWays[i] ? { ...r, oneWay: true } : r)),
      places: placeSpecs.map(([p, name], i) => ({ id: `p${i + 1}`, name, category: "shop", x: p.x, y: p.y })),
      blockedAreas: areas.map((polygon, i) => ({ id: `a${i + 1}`, kind: "wall" as const, polygon })),
    };
    return { ...doc, counters: countersFromDocument(doc) };
  });

export const gridSteps: fc.Arbitrary<number | null> = fc.constantFrom<number | null>(null, 10, 20, 25, 50);
