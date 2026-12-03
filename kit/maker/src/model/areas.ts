// Blocked area commands. Each takes a Document and returns a new one; the
// argument is never changed. A refused input gives an error code and the
// same Document, never a half-changed one.
//
// An area has at least 3 points. Points are kept inside the Work_Area_Size.
// A change that leaves the area as it is gives the same Document, so it is
// not a History step.

import type { BlockedAreaKind } from "@kit/index.js";
import { nextId } from "./ids.js";
import { clampToSize } from "./snap.js";
import type { BlockedAreaData, Document, Pt } from "./types.js";

/** The kinds the page offers, in the order it lists them. */
export const AREA_KINDS: readonly BlockedAreaKind[] = ["mountain", "water", "wall"];

/** The kind a new area starts with. */
export const DEFAULT_AREA_KIND: BlockedAreaKind = "mountain";

/** The fewest points an area has. */
export const MIN_AREA_POINTS = 3;

export type AreaErrorCode = "area-needs-three-points" | "bad-kind" | "bad-number";

export type AreaResult = { doc: Document; area?: BlockedAreaData } | { doc: Document; error: AreaErrorCode };

export function isAreaKind(value: unknown): value is BlockedAreaKind {
  return typeof value === "string" && (AREA_KINDS as readonly string[]).includes(value);
}

function isFinitePoint(p: Pt): boolean {
  return Number.isFinite(p.x) && Number.isFinite(p.y);
}

function refuse(doc: Document, error: AreaErrorCode): AreaResult {
  return { doc, error };
}

function replaceArea(doc: Document, id: string, change: (area: BlockedAreaData) => BlockedAreaData): Document {
  return { ...doc, blockedAreas: doc.blockedAreas.map((a) => (a.id === id ? change(a) : a)) };
}

function samePoint(a: Pt, b: Pt): boolean {
  return a.x === b.x && a.y === b.y;
}

/** Adds an area of `kind` with the given corners (3 or more), kept inside the Work_Area_Size. */
export function addArea(doc: Document, kind: BlockedAreaKind, points: readonly Pt[]): AreaResult {
  if (!isAreaKind(kind)) return refuse(doc, "bad-kind");
  if (points.length < MIN_AREA_POINTS) return refuse(doc, "area-needs-three-points");
  if (!points.every(isFinitePoint)) return refuse(doc, "bad-number");
  const { id, counters } = nextId(doc, "area");
  const polygon = points.map((p) => {
    const q = clampToSize(p, doc.size);
    return { x: q.x, y: q.y };
  });
  const area: BlockedAreaData = { id, kind, polygon };
  return { doc: { ...doc, blockedAreas: [...doc.blockedAreas, area], counters }, area };
}

/** Changes the kind of an area. The same kind, or an unknown id, gives the same Document. */
export function setAreaKind(doc: Document, areaId: string, kind: BlockedAreaKind): AreaResult {
  if (!isAreaKind(kind)) return refuse(doc, "bad-kind");
  const area = doc.blockedAreas.find((a) => a.id === areaId);
  if (!area || area.kind === kind) return { doc };
  return { doc: replaceArea(doc, areaId, (a) => ({ ...a, kind })) };
}

/** Moves one corner of an area. An unknown id or corner number gives the same Document. */
export function moveAreaVertex(doc: Document, areaId: string, vertex: number, to: Pt): AreaResult {
  if (!isFinitePoint(to)) return refuse(doc, "bad-number");
  const area = doc.blockedAreas.find((a) => a.id === areaId);
  if (!area || !Number.isInteger(vertex) || vertex < 0 || vertex >= area.polygon.length) return { doc };
  const point = clampToSize(to, doc.size);
  if (samePoint(area.polygon[vertex]!, point)) return { doc };
  return {
    doc: replaceArea(doc, areaId, (a) => ({
      ...a,
      polygon: a.polygon.map((p, i) => (i === vertex ? { x: point.x, y: point.y } : p)),
    })),
  };
}

/**
 * Adds a corner at `at` (kept inside the Work_Area_Size) between corner
 * `after` and the one that follows it. An unknown id or corner number gives
 * the same Document.
 */
export function insertAreaVertex(doc: Document, areaId: string, after: number, at: Pt): AreaResult {
  if (!isFinitePoint(at)) return refuse(doc, "bad-number");
  const area = doc.blockedAreas.find((a) => a.id === areaId);
  if (!area || !Number.isInteger(after) || after < 0 || after >= area.polygon.length) return { doc };
  const point = clampToSize(at, doc.size);
  return {
    doc: replaceArea(doc, areaId, (a) => ({
      ...a,
      polygon: [...a.polygon.slice(0, after + 1), { x: point.x, y: point.y }, ...a.polygon.slice(after + 1)],
    })),
  };
}

/**
 * Takes one corner away. An area keeps at least three corners: fewer gives
 * `area-needs-three-points` and the same Document, as an unknown id or corner
 * number gives the same Document.
 */
export function removeAreaVertex(doc: Document, areaId: string, vertex: number): AreaResult {
  const area = doc.blockedAreas.find((a) => a.id === areaId);
  if (!area || !Number.isInteger(vertex) || vertex < 0 || vertex >= area.polygon.length) return { doc };
  if (area.polygon.length <= MIN_AREA_POINTS) return refuse(doc, "area-needs-three-points");
  return { doc: replaceArea(doc, areaId, (a) => ({ ...a, polygon: a.polygon.filter((_, i) => i !== vertex) })) };
}

/**
 * Moves the whole area by (dx, dy). The move is cut short so that the area
 * stays inside the Work_Area_Size and keeps its shape; an area that does not
 * fit inside does not move.
 */
export function moveArea(doc: Document, areaId: string, dx: number, dy: number): AreaResult {
  if (!Number.isFinite(dx) || !Number.isFinite(dy)) return refuse(doc, "bad-number");
  const area = doc.blockedAreas.find((a) => a.id === areaId);
  if (!area) return { doc };
  const xs = area.polygon.map((p) => p.x);
  const ys = area.polygon.map((p) => p.y);
  const limit = (d: number, lo: number, hi: number): number => (lo <= hi ? Math.min(Math.max(d, lo), hi) : 0);
  const mx = limit(dx, -Math.min(...xs), doc.size.width - Math.max(...xs));
  const my = limit(dy, -Math.min(...ys), doc.size.height - Math.max(...ys));
  if (mx === 0 && my === 0) return { doc };
  return {
    doc: replaceArea(doc, areaId, (a) => ({
      ...a,
      polygon: a.polygon.map((p) => ({ x: p.x + mx, y: p.y + my })),
    })),
  };
}

/** Deletes an area. An unknown id gives the same Document. */
export function deleteArea(doc: Document, areaId: string): AreaResult {
  if (!doc.blockedAreas.some((a) => a.id === areaId)) return { doc };
  return { doc: { ...doc, blockedAreas: doc.blockedAreas.filter((a) => a.id !== areaId) } };
}
