// Ready-made landmarks for the Block tool: a stadium, a park, a car park, a
// container yard, a tower square and a farm. One click drops one. A landmark
// is not a thing of its own in the map file: it is a handful of ground
// shapes and blocks, added as one History step, and every part can then be
// moved, recoloured or deleted like any other ground shape or block. The
// first shape of every landmark lies under all its other parts, so the
// landmark can be moved and deleted as a whole through that shape.

import { nextId } from "./ids.js";
import { addGround } from "./ground.js";
import { wallColour } from "./props.js";
import type { BlockKind } from "./props.js";
import type { Document, PropData, Pt } from "./types.js";

export type LandmarkKind = "stadium" | "park" | "car-park" | "container-yard" | "tower-square" | "farm";

/** The landmarks the Block tool offers, in the order the page lists them. */
export const LANDMARK_KINDS: readonly LandmarkKind[] = ["stadium", "park", "car-park", "container-yard", "tower-square", "farm"];

export function isLandmarkKind(value: unknown): value is LandmarkKind {
  return typeof value === "string" && (LANDMARK_KINDS as readonly string[]).includes(value);
}

/** A flat shape of a landmark, round its middle. */
interface Flat {
  color: string;
  points: Pt[];
}

/** A block of a landmark: its middle, width, depth, height, turn in degrees and roof colour. */
interface Solid {
  kind: BlockKind;
  x: number;
  y: number;
  w: number;
  d: number;
  h: number;
  turn?: number;
  color: string;
}

interface Design {
  /** Half the width and half the depth of the whole landmark. */
  half: { x: number; y: number };
  flats: Flat[];
  solids: Solid[];
}

function oval(cx: number, cy: number, rx: number, ry: number, points = 20): Pt[] {
  return Array.from({ length: points }, (_, i) => {
    const a = (i / points) * Math.PI * 2;
    return { x: cx + Math.cos(a) * rx, y: cy + Math.sin(a) * ry };
  });
}

function box(cx: number, cy: number, w: number, d: number): Pt[] {
  return [
    { x: cx - w / 2, y: cy - d / 2 },
    { x: cx + w / 2, y: cy - d / 2 },
    { x: cx + w / 2, y: cy + d / 2 },
    { x: cx - w / 2, y: cy + d / 2 },
  ];
}

const PAVING = "#e4e0d6";
const GRASS = "#bfdc9c";
const PITCH = "#8fc46a";
const WATER = "#7cc4d8";
const TARMAC = "#b9bcc2";
const BAY = "#d5d7db";
const QUAY = "#d9d4c8";
const FIELD = "#e6d48a";
const SOIL = "#cdb383";
const YARD = "#e3dcc4";
const STAND = "#dfe2e7";
const TIMBER = "#c98a5a";
const GLASS = "#9fc3d8";
const CRATES = ["#d9694c", "#4f8fc4", "#e3b23c", "#5fa878"];

/** The designs, each round the point (0, 0). */
const DESIGNS: Readonly<Record<LandmarkKind, () => Design>> = {
  stadium: () => ({
    half: { x: 80, y: 66 },
    flats: [
      { color: PAVING, points: oval(0, 0, 80, 66) },
      { color: PITCH, points: box(0, 0, 84, 52) },
    ],
    solids: [
      { kind: "building", x: 0, y: -40, w: 96, d: 12, h: 12, color: STAND },
      { kind: "building", x: 0, y: 40, w: 96, d: 12, h: 12, color: STAND },
      { kind: "building", x: -54, y: 0, w: 12, d: 56, h: 9, color: STAND },
      { kind: "building", x: 54, y: 0, w: 12, d: 56, h: 9, color: STAND },
    ],
  }),
  park: () => ({
    half: { x: 70, y: 50 },
    flats: [
      { color: GRASS, points: oval(0, 0, 70, 50) },
      { color: PAVING, points: box(0, 18, 120, 5) },
      { color: WATER, points: oval(-22, -12, 24, 15, 16) },
    ],
    solids: [{ kind: "house", x: 34, y: -10, w: 16, d: 12, h: 5, color: TIMBER }],
  }),
  "car-park": () => ({
    half: { x: 50, y: 34 },
    flats: [
      { color: TARMAC, points: box(0, 0, 100, 68) },
      ...[-36, -18, 0, 18, 36].flatMap((x) => [
        { color: BAY, points: box(x, -20, 12, 22) },
        { color: BAY, points: box(x, 20, 12, 22) },
      ]),
    ],
    solids: [{ kind: "wall-block", x: 0, y: 0, w: 84, d: 2, h: 1, color: PAVING }],
  }),
  "container-yard": () => ({
    half: { x: 66, y: 46 },
    flats: [{ color: QUAY, points: box(0, 0, 132, 92) }],
    solids: [
      { kind: "building", x: -34, y: -26, w: 52, d: 28, h: 12, color: STAND },
      ...[0, 1, 2, 3, 4, 5].map(
        (i): Solid => ({
          kind: "wall-block",
          x: 14 + (i % 3) * 20,
          y: -32 + Math.floor(i / 3) * 14,
          w: 16,
          d: 7,
          h: i % 2 === 0 ? 8 : 4,
          color: CRATES[i % CRATES.length] as string,
        }),
      ),
      ...[0, 1, 2, 3, 4, 5, 6, 7].map(
        (i): Solid => ({
          kind: "wall-block",
          x: -48 + (i % 4) * 20,
          y: 14 + Math.floor(i / 4) * 16,
          w: 16,
          d: 7,
          h: i % 3 === 0 ? 8 : 4,
          color: CRATES[(i + 1) % CRATES.length] as string,
        }),
      ),
    ],
  }),
  "tower-square": () => ({
    half: { x: 48, y: 48 },
    flats: [
      { color: PAVING, points: oval(0, 0, 48, 48) },
      { color: GRASS, points: oval(0, 0, 30, 30, 16) },
      { color: PAVING, points: oval(0, 0, 18, 18, 12) },
    ],
    solids: [
      { kind: "building", x: 0, y: 0, w: 22, d: 22, h: 6, color: STAND },
      { kind: "tower", x: 0, y: 0, w: 12, d: 12, h: 46, turn: 45, color: GLASS },
    ],
  }),
  farm: () => ({
    half: { x: 80, y: 56 },
    flats: [
      { color: YARD, points: box(0, 0, 160, 112) },
      { color: FIELD, points: box(-34, -22, 76, 52) },
      { color: SOIL, points: box(-34, 30, 76, 40) },
      { color: GRASS, points: box(42, 2, 62, 100) },
    ],
    solids: [
      { kind: "house", x: 40, y: -22, w: 26, d: 16, h: 9, color: "#c8553d" },
      { kind: "house", x: 46, y: 6, w: 14, d: 12, h: 6, color: TIMBER },
      { kind: "tower", x: 22, y: -20, w: 8, d: 8, h: 16, color: STAND },
    ],
  }),
};

export type LandmarkResult =
  | { doc: Document; grounds: string[]; blocks: string[] }
  | { doc: Document; error: "bad-kind" | "bad-number" };

/**
 * Adds the landmark `kind` with its middle at `at`. The middle is moved in
 * from the edge so that the whole landmark lies inside the Work_Area_Size
 * (a map smaller than the landmark gets it in the middle). The result names
 * the ground shapes and the blocks that were added.
 */
export function addLandmark(doc: Document, kind: LandmarkKind, at: Pt): LandmarkResult {
  if (!isLandmarkKind(kind)) return { doc, error: "bad-kind" };
  if (!Number.isFinite(at.x) || !Number.isFinite(at.y)) return { doc, error: "bad-number" };
  const design = DESIGNS[kind]();
  const fit = (value: number, half: number, size: number): number =>
    size <= half * 2 ? size / 2 : Math.min(size - half, Math.max(half, value));
  const cx = fit(at.x, design.half.x, doc.size.width);
  const cy = fit(at.y, design.half.y, doc.size.height);

  let next = doc;
  const grounds: string[] = [];
  for (const flat of design.flats) {
    const made = addGround(next, flat.color, flat.points.map((p) => ({ x: cx + p.x, y: cy + p.y })));
    if ("error" in made || !made.ground) return { doc, error: "bad-number" };
    next = made.doc;
    grounds.push(made.ground.id);
  }
  const blocks: string[] = [];
  for (const solid of design.solids) {
    const { id, counters } = nextId(next, "prop");
    const prop: PropData = {
      id,
      kind: solid.kind,
      x: cx + solid.x,
      y: cy + solid.y,
      width: solid.w,
      height: solid.d,
      rotationDegrees: solid.turn ?? 0,
      blockHeight: solid.h,
      color: solid.color,
      sideColor: wallColour(solid.color),
    };
    next = { ...next, props: [...next.props, prop], counters };
    blocks.push(id);
  }
  return { doc: next, grounds, blocks };
}
