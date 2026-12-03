// Block prop commands. Each takes a Document and returns a new one; the
// argument is never changed. A refused input gives an error code and the
// same Document, never a half-changed one.
//
// A block prop is a Prop whose kind is one of BLOCK_KINDS and whose id is
// not a Building part (`bld-<k>-<i>`). Every other Prop an imported file
// holds is kept as it is: no command here edits, moves or deletes it.
// A block's width and depth are the Prop's `width` and `height` (its
// footprint); `blockHeight` is how tall it stands in the tilted view.
// A block may have a colour of its own: `color` is its roof (and the block
// itself seen from above), `sideColor` its walls, a darker shade of it.

import { nextId } from "./ids.js";
import { clampToSize } from "./snap.js";
import type { Document, PropData, Pt } from "./types.js";

export type BlockKind = "building" | "house" | "tower" | "wall-block";

/** The kinds the Block Tool offers, in the order the page lists them. */
export const BLOCK_KINDS: readonly BlockKind[] = ["building", "house", "tower", "wall-block"];

/** The kind a new block starts with. */
export const DEFAULT_BLOCK_KIND: BlockKind = "building";

/** Width, depth and blockHeight a new block of each kind starts with. */
export const BLOCK_DEFAULTS: Readonly<Record<BlockKind, { width: number; depth: number; blockHeight: number }>> = {
  building: { width: 24, depth: 20, blockHeight: 12 },
  house: { width: 16, depth: 14, blockHeight: 6 },
  tower: { width: 12, depth: 12, blockHeight: 24 },
  "wall-block": { width: 20, depth: 4, blockHeight: 3 },
};

export type PropErrorCode = "bad-kind" | "bad-size" | "bad-block-height" | "bad-rotation" | "bad-number" | "bad-colour";

/** The colour the Details panel shows for a block that has none of its own. */
export const BLOCK_PLAIN_COLOUR = "#c9c2ae";

/** How dark the walls are next to the roof: each colour part times this. */
export const WALL_SHADE = 0.8;

const COLOUR = /^#[0-9a-f]{6}$/i;

/** The wall colour that goes with a roof colour. */
export function wallColour(roof: string): string {
  const part = (at: number): string =>
    Math.round(parseInt(roof.slice(at, at + 2), 16) * WALL_SHADE)
      .toString(16)
      .padStart(2, "0");
  return ["#", part(1), part(3), part(5)].join("");
}

export type PropResult = { doc: Document; prop?: PropData } | { doc: Document; error: PropErrorCode };

export function isBlockKind(value: unknown): value is BlockKind {
  return typeof value === "string" && (BLOCK_KINDS as readonly string[]).includes(value);
}

/** True for a Prop the block commands may change; false for every other Prop. */
export function isBlockProp(prop: PropData): boolean {
  return isBlockKind(prop.kind) && !/^bld-\d+-\d+$/.test(prop.id);
}

function refuse(doc: Document, error: PropErrorCode): PropResult {
  return { doc, error };
}

function findBlock(doc: Document, id: string): PropData | undefined {
  const prop = doc.props.find((p) => p.id === id);
  return prop && isBlockProp(prop) ? prop : undefined;
}

function replaceProp(doc: Document, id: string, change: (prop: PropData) => PropData): Document {
  return { ...doc, props: doc.props.map((p) => (p.id === id ? change(p) : p)) };
}

/** Adds a block of `kind` centred at `at` (kept inside the Work_Area_Size) with the kind's default size. */
export function addBlock(doc: Document, kind: BlockKind, at: Pt): PropResult {
  if (!isBlockKind(kind)) return refuse(doc, "bad-kind");
  if (!Number.isFinite(at.x) || !Number.isFinite(at.y)) return refuse(doc, "bad-number");
  const { id, counters } = nextId(doc, "prop");
  const size = BLOCK_DEFAULTS[kind];
  const p = clampToSize(at, doc.size);
  const prop: PropData = {
    id,
    kind,
    x: p.x,
    y: p.y,
    width: size.width,
    height: size.depth,
    rotationDegrees: 0,
    blockHeight: size.blockHeight,
  };
  return { doc: { ...doc, props: [...doc.props, prop], counters }, prop };
}

/** Changes the kind of a block (its size stays). The same kind, an unknown id or another kind of Prop gives the same Document. */
export function setBlockKind(doc: Document, id: string, kind: BlockKind): PropResult {
  if (!isBlockKind(kind)) return refuse(doc, "bad-kind");
  const prop = findBlock(doc, id);
  if (!prop || prop.kind === kind) return { doc };
  return { doc: replaceProp(doc, id, (p) => ({ ...p, kind })) };
}

/** The largest width, depth or height of a block: as far as a map reaches. */
export const MAX_BLOCK_SIZE = 100_000;

/** The largest turn of a block either way, in degrees: one full circle. */
export const MAX_BLOCK_ROTATION = 360;

function isSize(value: number): boolean {
  return typeof value === "number" && Number.isFinite(value) && value > 0 && value <= MAX_BLOCK_SIZE;
}

/** Sets the width. Not a number above 0 and up to `MAX_BLOCK_SIZE` keeps the old value and gives `bad-size`. */
export function setBlockWidth(doc: Document, id: string, width: number): PropResult {
  if (!isSize(width)) return refuse(doc, "bad-size");
  const prop = findBlock(doc, id);
  if (!prop || prop.width === width) return { doc };
  return { doc: replaceProp(doc, id, (p) => ({ ...p, width })) };
}

/** Sets the depth (the Prop's `height`). Not a number above 0 and up to `MAX_BLOCK_SIZE` keeps the old value and gives `bad-size`. */
export function setBlockDepth(doc: Document, id: string, depth: number): PropResult {
  if (!isSize(depth)) return refuse(doc, "bad-size");
  const prop = findBlock(doc, id);
  if (!prop || prop.height === depth) return { doc };
  return { doc: replaceProp(doc, id, (p) => ({ ...p, height: depth })) };
}

/** Sets `blockHeight`. Not a number from 0 to `MAX_BLOCK_SIZE` keeps the old value and gives `bad-block-height`. */
export function setBlockHeight(doc: Document, id: string, blockHeight: number): PropResult {
  if (typeof blockHeight !== "number" || !Number.isFinite(blockHeight) || blockHeight < 0 || blockHeight > MAX_BLOCK_SIZE) {
    return refuse(doc, "bad-block-height");
  }
  const prop = findBlock(doc, id);
  if (!prop || prop.blockHeight === blockHeight) return { doc };
  return { doc: replaceProp(doc, id, (p) => ({ ...p, blockHeight })) };
}

/**
 * Gives a block a colour of its own (`#rrggbb`): its roof gets the colour,
 * its walls a darker shade. `null` takes the block's own colour away, so it
 * is drawn in the colours of the map again. The colour it already has, an
 * unknown id or another kind of Prop gives the same Document.
 */
export function setBlockColour(doc: Document, id: string, colour: string | null): PropResult {
  if (colour !== null && (typeof colour !== "string" || !COLOUR.test(colour))) return refuse(doc, "bad-colour");
  const prop = findBlock(doc, id);
  if (!prop) return { doc };
  if (colour === null) {
    if (prop.color === undefined && prop.sideColor === undefined) return { doc };
    return {
      doc: replaceProp(doc, id, (p) => {
        const { color: _roof, sideColor: _walls, ...plain } = p;
        return plain;
      }),
    };
  }
  const color = colour.toLowerCase();
  const sideColor = wallColour(color);
  if (prop.color === color && prop.sideColor === sideColor) return { doc };
  return { doc: replaceProp(doc, id, (p) => ({ ...p, color, sideColor })) };
}

/** Sets the rotation in degrees. Not a number within `MAX_BLOCK_ROTATION` either way keeps the old value and gives `bad-rotation`. */
export function setBlockRotation(doc: Document, id: string, degrees: number): PropResult {
  if (typeof degrees !== "number" || !Number.isFinite(degrees) || Math.abs(degrees) > MAX_BLOCK_ROTATION) {
    return refuse(doc, "bad-rotation");
  }
  const prop = findBlock(doc, id);
  if (!prop || prop.rotationDegrees === degrees) return { doc };
  return { doc: replaceProp(doc, id, (p) => ({ ...p, rotationDegrees: degrees })) };
}

/** Moves a block to `to`, kept inside the Work_Area_Size. */
export function moveBlock(doc: Document, id: string, to: Pt): PropResult {
  if (!Number.isFinite(to.x) || !Number.isFinite(to.y)) return refuse(doc, "bad-number");
  const prop = findBlock(doc, id);
  if (!prop) return { doc };
  const p = clampToSize(to, doc.size);
  if (prop.x === p.x && prop.y === p.y) return { doc };
  return { doc: replaceProp(doc, id, (q) => ({ ...q, x: p.x, y: p.y })) };
}

/** Deletes a block. An unknown id or another kind of Prop gives the same Document. */
export function deleteBlock(doc: Document, id: string): PropResult {
  if (!findBlock(doc, id)) return { doc };
  return { doc: { ...doc, props: doc.props.filter((p) => p.id !== id) } };
}
