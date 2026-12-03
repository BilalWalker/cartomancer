// Ground shapes: filled shapes of the ground (grass, sand, water, a square)
// that the kit draws under everything else. They are decoration: they block
// no road. A later shape lies on an earlier one. A shape is moved whole, or
// reshaped one corner at a time. Pure: every command gives a
// new Document and leaves the old one as it was.

import { clampToSize } from "./snap.js";
import type { Document, GroundAreaData, Pt } from "./types.js";

/** The colours the Ground choice offers, by name. */
export const GROUND_PRESETS = {
  grass: "#cfe3b0",
  park: "#a9d391",
  wood: "#7fb56c",
  sand: "#f3dc9a",
  water: "#4fb0c4",
  paved: "#e6e1cf",
  rock: "#b3a98f",
} as const;

export type GroundPreset = keyof typeof GROUND_PRESETS;

export const GROUND_PRESET_NAMES = Object.keys(GROUND_PRESETS) as GroundPreset[];

function isFinitePoint(p: Pt): boolean {
  return Number.isFinite(p.x) && Number.isFinite(p.y);
}

/** The fewest corners a ground shape has. */
export const MIN_GROUND_POINTS = 3;

/** A colour as the page's colour field gives it: "#" and six hex digits. */
const COLOUR = /^#[0-9a-fA-F]{6}$/;

export function isGroundColour(value: unknown): value is string {
  return typeof value === "string" && COLOUR.test(value);
}

export type GroundErrorCode = "bad-colour" | "ground-needs-three-points" | "bad-number";

export type GroundResult = { doc: Document; ground?: GroundAreaData } | { doc: Document; error: GroundErrorCode };

function nextGroundId(doc: Document): string {
  const used = new Set((doc.groundAreas ?? []).map((g) => g.id));
  let n = (doc.groundAreas ?? []).length + 1;
  while (used.has(["ground", n].join("-"))) n += 1;
  return ["ground", n].join("-");
}

/** Adds a ground shape of `color` with the given corners (3 or more), kept inside the Work_Area_Size. */
export function addGround(doc: Document, color: string, points: readonly Pt[]): GroundResult {
  if (!isGroundColour(color)) return { doc, error: "bad-colour" };
  if (points.length < MIN_GROUND_POINTS) return { doc, error: "ground-needs-three-points" };
  if (!points.every(isFinitePoint)) return { doc, error: "bad-number" };
  const ground: GroundAreaData = {
    id: nextGroundId(doc),
    color: color.toLowerCase(),
    polygon: points.map((p) => {
      const q = clampToSize(p, doc.size);
      return { x: q.x, y: q.y };
    }),
  };
  return { doc: { ...doc, groundAreas: [...(doc.groundAreas ?? []), ground] }, ground };
}

/** Changes the colour of a ground shape. The same colour, or an unknown id, gives the same Document. */
export function setGroundColour(doc: Document, groundId: string, color: string): GroundResult {
  if (!isGroundColour(color)) return { doc, error: "bad-colour" };
  const wanted = color.toLowerCase();
  const ground = (doc.groundAreas ?? []).find((g) => g.id === groundId);
  if (!ground || ground.color === wanted) return { doc };
  return { doc: { ...doc, groundAreas: (doc.groundAreas ?? []).map((g) => (g.id === groundId ? { ...g, color: wanted } : g)) } };
}

/**
 * Deletes a ground shape. An unknown id gives the same Document; the last
 * shape gone leaves the Document with no ground list at all, as a new map has.
 */
export function deleteGround(doc: Document, groundId: string): GroundResult {
  const all = doc.groundAreas ?? [];
  if (!all.some((g) => g.id === groundId)) return { doc };
  const kept = all.filter((g) => g.id !== groundId);
  if (kept.length > 0) return { doc: { ...doc, groundAreas: kept } };
  const { groundAreas: _gone, ...rest } = doc;
  return { doc: rest };
}

/** What a move gives: a new Document, the same one when nothing moved, or a refusal. */
export type GroundMoveResult = { doc: Document } | { doc: Document; error: "bad-number" };

function replaceGround(doc: Document, groundId: string, change: (g: GroundAreaData) => GroundAreaData): Document {
  return { ...doc, groundAreas: (doc.groundAreas ?? []).map((g) => (g.id === groundId ? change(g) : g)) };
}

/**
 * Moves one corner of a ground shape to `to`, kept inside the Work_Area_Size.
 * An unknown shape or corner, or the place the corner already has, gives the
 * same Document.
 */
export function moveGroundVertex(doc: Document, groundId: string, vertex: number, to: Pt): GroundMoveResult {
  if (!isFinitePoint(to)) return { doc, error: "bad-number" };
  const ground = (doc.groundAreas ?? []).find((g) => g.id === groundId);
  if (!ground || !Number.isInteger(vertex) || vertex < 0 || vertex >= ground.polygon.length) return { doc };
  const point = clampToSize(to, doc.size);
  const old = ground.polygon[vertex] as Pt;
  if (old.x === point.x && old.y === point.y) return { doc };
  return {
    doc: replaceGround(doc, groundId, (g) => ({
      ...g,
      polygon: g.polygon.map((p, i) => (i === vertex ? { x: point.x, y: point.y } : p)),
    })),
  };
}

export type GroundCornerResult =
  | { doc: Document }
  | { doc: Document; error: "bad-number" | "ground-needs-three-points" };

/**
 * Adds a corner at `at` (kept inside the Work_Area_Size) between corner
 * `after` and the one that follows it. An unknown shape or corner gives the
 * same Document.
 */
export function insertGroundVertex(doc: Document, groundId: string, after: number, at: Pt): GroundCornerResult {
  if (!isFinitePoint(at)) return { doc, error: "bad-number" };
  const ground = (doc.groundAreas ?? []).find((g) => g.id === groundId);
  if (!ground || !Number.isInteger(after) || after < 0 || after >= ground.polygon.length) return { doc };
  const point = clampToSize(at, doc.size);
  return {
    doc: replaceGround(doc, groundId, (g) => ({
      ...g,
      polygon: [...g.polygon.slice(0, after + 1), { x: point.x, y: point.y }, ...g.polygon.slice(after + 1)],
    })),
  };
}

/**
 * Takes one corner away. A ground shape keeps at least three corners: fewer
 * gives `ground-needs-three-points` and the same Document.
 */
export function removeGroundVertex(doc: Document, groundId: string, vertex: number): GroundCornerResult {
  const ground = (doc.groundAreas ?? []).find((g) => g.id === groundId);
  if (!ground || !Number.isInteger(vertex) || vertex < 0 || vertex >= ground.polygon.length) return { doc };
  if (ground.polygon.length <= MIN_GROUND_POINTS) return { doc, error: "ground-needs-three-points" };
  return { doc: replaceGround(doc, groundId, (g) => ({ ...g, polygon: g.polygon.filter((_, i) => i !== vertex) })) };
}

/**
 * Moves a whole ground shape by (dx, dy). The move is cut short so that the
 * shape stays inside the Work_Area_Size and keeps its form; a shape that
 * fills the map from edge to edge does not move that way.
 */
export function moveGround(doc: Document, groundId: string, dx: number, dy: number): GroundMoveResult {
  if (!Number.isFinite(dx) || !Number.isFinite(dy)) return { doc, error: "bad-number" };
  const ground = (doc.groundAreas ?? []).find((g) => g.id === groundId);
  if (!ground) return { doc };
  const xs = ground.polygon.map((p) => p.x);
  const ys = ground.polygon.map((p) => p.y);
  const limit = (d: number, lo: number, hi: number): number => (lo <= hi ? Math.min(Math.max(d, lo), hi) : 0);
  const mx = limit(dx, -Math.min(...xs), doc.size.width - Math.max(...xs));
  const my = limit(dy, -Math.min(...ys), doc.size.height - Math.max(...ys));
  if (mx === 0 && my === 0) return { doc };
  return {
    doc: replaceGround(doc, groundId, (g) => ({ ...g, polygon: g.polygon.map((p) => ({ x: p.x + mx, y: p.y + my })) })),
  };
}

/**
 * Puts a ground shape on top of the others ("front") or under them ("back").
 * The shapes are drawn in the order of the list, so this moves the shape to
 * the end or the start of it. A shape already there, or an unknown id, gives
 * the same Document.
 */
export function orderGround(doc: Document, groundId: string, to: "front" | "back"): { doc: Document } {
  const all = doc.groundAreas ?? [];
  const at = all.findIndex((g) => g.id === groundId);
  if (at < 0 || at === (to === "front" ? all.length - 1 : 0)) return { doc };
  const ground = all[at] as GroundAreaData;
  const rest = all.filter((g) => g.id !== groundId);
  return { doc: { ...doc, groundAreas: to === "front" ? [...rest, ground] : [ground, ...rest] } };
}

function inside(p: Pt, poly: readonly Pt[]): boolean {
  let hit = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i] as Pt;
    const b = poly[j] as Pt;
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) hit = !hit;
  }
  return hit;
}

/** The ground shape under a point: the one drawn last of those that hold it, or undefined. */
export function groundAt(doc: Document, p: Pt): GroundAreaData | undefined {
  const all = doc.groundAreas ?? [];
  for (let i = all.length - 1; i >= 0; i -= 1) {
    const ground = all[i] as GroundAreaData;
    if (inside(p, ground.polygon)) return ground;
  }
  return undefined;
}
