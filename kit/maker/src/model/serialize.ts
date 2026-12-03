// Export and import of the Map_File. A thin layer over the kit: the text is
// written by the kit's `saveMap` (key order, indentation and final newline are
// the kit's) and read through an Engine that is given in.

import { saveMap } from "@kit/index.js";
import type { Engine, EngineMap } from "@kit/index.js";
import { importErrors } from "../voice.js";
import { countersFromDocument } from "./ids.js";
import { MAX_BLOCK_ROTATION, MAX_BLOCK_SIZE } from "./props.js";
import type { Document, WorkAreaSize } from "./types.js";

/** Largest file text the maker reads, in characters. */
export const MAX_FILE_CHARS = 20 * 1024 * 1024;

export const DEFAULT_SIZE: WorkAreaSize = { width: 800, height: 600 };

/** Margin kept between the items and the edge of the Work_Area_Size. */
const MARGIN = 50;
/** Sizes above this are raised only as far as the items need, with a note. */
const SOFT_MAX = 4000;

/**
 * The farthest an item of an opened map may lie from the top left corner, to
 * any side, in world units: 25 times the largest new map. The kit reads a
 * map with an item a billion units away, but the maker's drawing area would
 * grow to hold it and Fill streets would walk a road that long.
 */
export const MAX_MAP_REACH = 100_000;

/**
 * A map with more items than this (points, roads, places, blocks and trees,
 * and the corners of its areas and ground shapes) opens with a note that the
 * maker will be slow. The largest map of City Run has about 30000.
 */
export const LARGE_MAP_ITEMS = 50_000;

export type ImportNote =
  | {
      code: "unknown-field";
      /** The part of the file: "file", "nodes", "roads", ... */
      where: string;
      field: string;
    }
  | { code: "size-raised"; size: WorkAreaSize }
  | { code: "large"; items: number };

export type ImportResult =
  | { doc: Document; notes: ImportNote[] }
  | { error: string; errors: string[] };

/** The fields the map file format lists, per part of the file. */
const FILE_FIELDS: Record<string, readonly string[]> = {
  file: ["formatVersion", "nodes", "roads", "places", "blockedAreas", "props", "groundAreas", "backgroundPicture", "style"],
  nodes: ["id", "x", "y", "elevation"],
  roads: ["id", "fromNodeId", "toNodeId", "width", "kind", "oneWay", "centerLine", "speed", "name"],
  places: ["id", "name", "category", "x", "y", "icon", "color"],
  blockedAreas: ["id", "kind", "polygon"],
  props: ["id", "kind", "x", "y", "width", "height", "rotationDegrees", "blockHeight", "color", "sideColor", "shape"],
  groundAreas: ["id", "color", "polygon"],
  backgroundPicture: ["ref", "scale", "opacity"],
  style: ["colors", "lineStyles"],
  lineStyles: ["width", "dash"],
};

/** The map file text of a Document, written by the kit's `saveMap`. */
export function documentToText(doc: Document): string {
  const map: EngineMap = {
    formatVersion: 1,
    nodes: doc.nodes,
    roads: doc.roads,
    places: doc.places,
    blockedAreas: doc.blockedAreas,
    props: doc.props,
    ...(doc.groundAreas !== undefined ? { groundAreas: doc.groundAreas } : {}),
    ...(doc.backgroundPicture !== undefined ? { backgroundPicture: doc.backgroundPicture } : {}),
    style: doc.style,
    usableRoadIds: new Set<string>(),
    blockedRoads: [],
  };
  return saveMap(map);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function unknownFieldNotes(raw: unknown): ImportNote[] {
  const notes: ImportNote[] = [];
  const seen = new Set<string>();
  const check = (where: string, value: unknown): void => {
    if (!isRecord(value)) return;
    const known = FILE_FIELDS[where] ?? [];
    for (const field of Object.keys(value)) {
      const key = `${where}\u0000${field}`;
      if (known.includes(field) || seen.has(key)) continue;
      seen.add(key);
      notes.push({ code: "unknown-field", where, field });
    }
  };
  if (!isRecord(raw)) return notes;
  check("file", raw);
  for (const list of ["nodes", "roads", "places", "blockedAreas", "props", "groundAreas"]) {
    const items = raw[list];
    if (Array.isArray(items)) for (const item of items) check(list, item);
  }
  check("backgroundPicture", raw["backgroundPicture"]);
  const style = raw["style"];
  check("style", style);
  if (isRecord(style) && isRecord(style["lineStyles"])) {
    for (const line of Object.values(style["lineStyles"])) check("lineStyles", line);
  }
  return notes;
}

function roundUp(coordinate: number): number {
  return Math.ceil((coordinate + MARGIN) / 100) * 100;
}

/** The Work_Area_Size that holds every item with a margin of 50, at least 800 by 600. */
function deriveSize(doc: Omit<Document, "size" | "counters">): WorkAreaSize {
  let maxX = 0;
  let maxY = 0;
  const see = (x: number, y: number): void => {
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
  };
  for (const n of doc.nodes) see(n.x, n.y);
  for (const p of doc.places) see(p.x, p.y);
  for (const p of doc.props) see(p.x, p.y);
  for (const a of doc.blockedAreas) for (const v of a.polygon) see(v.x, v.y);
  return {
    width: Math.max(DEFAULT_SIZE.width, roundUp(maxX)),
    height: Math.max(DEFAULT_SIZE.height, roundUp(maxY)),
  };
}

/** True when a node, place, block or corner of the map lies farther than `MAX_MAP_REACH` from the top left corner. */
function reachesTooFar(doc: Omit<Document, "size" | "counters">): boolean {
  const far = (p: { x: number; y: number }): boolean => Math.abs(p.x) > MAX_MAP_REACH || Math.abs(p.y) > MAX_MAP_REACH;
  return (
    doc.nodes.some(far) ||
    doc.places.some(far) ||
    doc.props.some(far) ||
    doc.blockedAreas.some((a) => a.polygon.some(far)) ||
    (doc.groundAreas ?? []).some((g) => g.polygon.some(far))
  );
}

/** How many points, roads, places, blocks, trees and corners the map has. */
function itemCount(doc: Omit<Document, "size" | "counters">): number {
  let corners = 0;
  for (const a of doc.blockedAreas) corners += a.polygon.length;
  for (const g of doc.groundAreas ?? []) corners += g.polygon.length;
  return doc.nodes.length + doc.roads.length + doc.places.length + doc.props.length + corners;
}

/** True when a block or tree is wider, deeper or higher than `MAX_BLOCK_SIZE`. */
function hasTooBigProp(props: EngineMap["props"]): boolean {
  return props.some((p) => p.width > MAX_BLOCK_SIZE || p.height > MAX_BLOCK_SIZE || (p.blockHeight ?? 0) > MAX_BLOCK_SIZE);
}

/**
 * The props with every turn within one full circle either way: a turn
 * beyond that is drawn the same as its remainder, and the remainder is a
 * number the Details panel can show and take back.
 */
function withTurnsInOneCircle(props: EngineMap["props"]): EngineMap["props"] {
  if (props.every((p) => Math.abs(p.rotationDegrees) <= MAX_BLOCK_ROTATION)) return props;
  return props.map((p) =>
    Math.abs(p.rotationDegrees) <= MAX_BLOCK_ROTATION ? p : { ...p, rotationDegrees: (p.rotationDegrees % 360) + 0 },
  );
}

/**
 * Reads map file text through `engine` (which keeps the loaded map as a side
 * effect). On any failure no Document is returned and `error` is the first
 * message in plain words.
 */
export function textToDocument(text: string, engine: Pick<Engine, "loadMap" | "getMap">): ImportResult {
  if (typeof (text as unknown) !== "string") {
    const error = importErrors.notText;
    return { error, errors: [error] };
  }
  if (text.length > MAX_FILE_CHARS) {
    const error = importErrors.tooLarge;
    return { error, errors: [error] };
  }
  const loaded = engine.loadMap(text);
  if ("errors" in loaded) {
    const errors = loaded.errors.map((e) => e.message);
    return { error: errors[0] ?? importErrors.unreadable, errors };
  }
  const map = engine.getMap();
  if (map === undefined) {
    const error = importErrors.unreadable;
    return { error, errors: [error] };
  }

  const parts = {
    nodes: map.nodes,
    roads: map.roads,
    places: map.places,
    blockedAreas: map.blockedAreas,
    props: withTurnsInOneCircle(map.props),
    ...(map.groundAreas !== undefined ? { groundAreas: map.groundAreas } : {}),
    ...(map.backgroundPicture !== undefined ? { backgroundPicture: map.backgroundPicture } : {}),
    style: map.style,
  };
  if (reachesTooFar(parts)) {
    const error = importErrors.tooFar;
    return { error, errors: [error] };
  }
  if (hasTooBigProp(parts.props)) {
    const error = importErrors.tooBig;
    return { error, errors: [error] };
  }
  const size = deriveSize(parts);
  const doc: Document = { size, ...parts, counters: countersFromDocument(parts) };

  const notes: ImportNote[] = [];
  try {
    notes.push(...unknownFieldNotes(JSON.parse(text)));
  } catch {
    // The Engine has accepted the text, so it is valid JSON; nothing to note.
  }
  if (size.width > SOFT_MAX || size.height > SOFT_MAX) notes.push({ code: "size-raised", size });
  const items = itemCount(parts);
  if (items > LARGE_MAP_ITEMS) notes.push({ code: "large", items });
  return { doc, notes };
}
