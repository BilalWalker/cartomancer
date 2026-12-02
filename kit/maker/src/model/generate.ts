// A generated map of a chosen number of roads, for speed measurement and
// tests. A grid of streets with a small seeded wobble on each corner, so the
// same seed always gives the same Document. Not used by the page.

import { blankDocument } from "./blank.js";
import { countersFromDocument } from "./ids.js";
import type { Document, NodeData, PlaceData, RoadData } from "./types.js";

/** Distance between neighbouring corners of the grid, in world units. */
const SPACING = 40;
/** Largest wobble of a corner on each axis; well under half of SPACING, so streets never cross. */
const WOBBLE = 8;
const PLACE_COUNT = 20;

/** A small seeded generator (mulberry32): the numbers depend on the seed alone. */
function seededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * A Document with exactly `roadCount` roads on a connected grid of streets
 * (every road joins two corners that are neighbours, so the map has no
 * crossing without a Node). Every fifth road is main, the rest are side
 * streets; every twentieth road is one-way.
 */
export function generateDocument(roadCount: number, seed: number): Document {
  if (!Number.isInteger(roadCount) || roadCount < 1) throw new RangeError("bad-road-count");
  const random = seededRandom(seed);

  // A square grid of `side` by `side` corners has 2 * side * (side - 1) streets.
  let side = 2;
  while (2 * side * (side - 1) < roadCount) side += 1;

  // Roads in a fixed order: along a row, then down to the next row, and so
  // on. Every prefix of this order is one connected map.
  const pairs: Array<[number, number]> = [];
  const index = (column: number, row: number): number => row * side + column;
  for (let row = 0; row < side; row++) {
    for (let column = 0; column + 1 < side; column++) pairs.push([index(column, row), index(column + 1, row)]);
    if (row + 1 < side) {
      for (let column = 0; column < side; column++) pairs.push([index(column, row), index(column, row + 1)]);
    }
  }
  const chosen = pairs.slice(0, roadCount);

  const used = new Set<number>();
  for (const [a, b] of chosen) {
    used.add(a);
    used.add(b);
  }
  const nodeIds = new Map<number, string>();
  const nodes: NodeData[] = [];
  let nodeNumber = 1;
  for (let i = 0; i < side * side; i++) {
    if (!used.has(i)) continue;
    const id = `n${nodeNumber++}`;
    nodeIds.set(i, id);
    const column = i % side;
    const row = Math.floor(i / side);
    nodes.push({
      id,
      x: 50 + column * SPACING + Math.round((random() * 2 - 1) * WOBBLE),
      y: 50 + row * SPACING + Math.round((random() * 2 - 1) * WOBBLE),
    });
  }

  const roads: RoadData[] = chosen.map(([a, b], i) => ({
    id: `r${i + 1}`,
    fromNodeId: nodeIds.get(a)!,
    toNodeId: nodeIds.get(b)!,
    width: i % 5 === 0 ? 12 : 8,
    kind: i % 5 === 0 ? "main" : "side",
    ...(i % 20 === 19 ? { oneWay: true } : {}),
  }));

  const places: PlaceData[] = [];
  for (let k = 0; k < PLACE_COUNT && nodes.length > 0; k++) {
    const node = nodes[Math.floor(random() * nodes.length)]!;
    places.push({ id: `p${k + 1}`, name: `Place ${k + 1}`, category: "other", x: node.x, y: node.y });
  }

  const base = blankDocument({ width: 800, height: 600 });
  const parts = { nodes, roads, places, blockedAreas: [], props: [] };
  const maxX = nodes.reduce((m, n) => Math.max(m, n.x), 0);
  const maxY = nodes.reduce((m, n) => Math.max(m, n.y), 0);
  return {
    ...base,
    ...parts,
    size: {
      width: Math.max(800, Math.ceil((maxX + 50) / 100) * 100),
      height: Math.max(600, Math.ceil((maxY + 50) / 100) * 100),
    },
    counters: countersFromDocument(parts),
  };
}
