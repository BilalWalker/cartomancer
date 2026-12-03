// Building designs: a footprint, a base height, tiers, a roof and two
// colours, put down as one shaped block with the Building tool. Ready-made
// designs to start from, and a check for designs read back from storage.

import { MAX_BUILDING_TIERS } from "@kit/index.js";
import type { BuildingRoof, BuildingShape, BuildingTier } from "@kit/index.js";
import { roadTurnAt } from "./fill-buildings.js";
import { nextId } from "./ids.js";
import type { Document, PropData, Pt } from "./types.js";

/** The kind of prop a design is put down as. */
export type DesignKind = "building" | "house" | "tower";

export const DESIGN_KINDS: readonly DesignKind[] = ["building", "house", "tower"];

export const ROOFS: readonly BuildingRoof[] = ["flat", "pitched", "spire"];

export interface BuildingDesign {
  /** The user's name for a design of their own; empty for a ready-made one. */
  name: string;
  kind: DesignKind;
  /** The footprint along the turn, and across it, in world units. */
  width: number;
  depth: number;
  /** The height of the base block. */
  height: number;
  tiers: BuildingTier[];
  roof: BuildingRoof;
  /** A spire's height; 0 lets the kit choose (the top part's shorter side). */
  spireHeight: number;
  roofColor: string;
  wallColor: string;
}

/** The smallest and largest size a design's footprint and heights may have. */
export const DESIGN_MIN = 2;
export const DESIGN_MAX = 200;

export type PresetId = "cube" | "cuboid" | "house" | "terrace" | "spireTower" | "stepped" | "podium";

export const PRESET_IDS: readonly PresetId[] = ["cube", "cuboid", "house", "terrace", "spireTower", "stepped", "podium"];

const design = (part: Omit<BuildingDesign, "name">): BuildingDesign => ({ name: "", ...part });

/** The ready-made designs: a cube or a cuboid to start from scratch, and a few kinds of building. */
export const PRESETS: Readonly<Record<PresetId, BuildingDesign>> = {
  cube: design({ kind: "building", width: 20, depth: 20, height: 20, tiers: [], roof: "flat", spireHeight: 0, roofColor: "#d9d6cf", wallColor: "#bfbab0" }),
  cuboid: design({ kind: "building", width: 32, depth: 18, height: 12, tiers: [], roof: "flat", spireHeight: 0, roofColor: "#d9d6cf", wallColor: "#bfbab0" }),
  house: design({ kind: "house", width: 14, depth: 11, height: 6, tiers: [], roof: "pitched", spireHeight: 0, roofColor: "#b8664a", wallColor: "#efe3cf" }),
  terrace: design({ kind: "building", width: 46, depth: 13, height: 10, tiers: [], roof: "pitched", spireHeight: 0, roofColor: "#7d6f66", wallColor: "#d8b49a" }),
  spireTower: design({
    kind: "tower",
    width: 18,
    depth: 18,
    height: 44,
    tiers: [{ inset: 3, height: 14 }],
    roof: "spire",
    spireHeight: 28,
    roofColor: "#c8ccd2",
    wallColor: "#9fb3c8",
  }),
  stepped: design({
    kind: "tower",
    width: 30,
    depth: 30,
    height: 30,
    tiers: [
      { inset: 4, height: 20 },
      { inset: 4, height: 14 },
      { inset: 3, height: 10 },
    ],
    roof: "flat",
    spireHeight: 0,
    roofColor: "#e6dfd4",
    wallColor: "#c9b9a5",
  }),
  podium: design({
    kind: "tower",
    width: 44,
    depth: 32,
    height: 8,
    tiers: [{ inset: 10, height: 56 }],
    roof: "flat",
    spireHeight: 0,
    roofColor: "#d4dbe2",
    wallColor: "#8fa7bd",
  }),
};

/** The shape a design gives its prop; none for a plain flat block. */
export function shapeOf(d: BuildingDesign): BuildingShape | undefined {
  const shape: BuildingShape = {};
  if (d.tiers.length > 0) shape.tiers = d.tiers.map((t) => ({ inset: t.inset, height: t.height }));
  if (d.roof !== "flat") shape.roof = d.roof;
  if (d.roof === "spire" && d.spireHeight > 0) shape.spireHeight = d.spireHeight;
  return Object.keys(shape).length === 0 ? undefined : shape;
}

/** The whole height of a design: its base, its tiers and its spire. */
export function designHeight(d: BuildingDesign): number {
  return d.height + d.tiers.reduce((sum, t) => sum + t.height, 0) + (d.roof === "spire" ? d.spireHeight || Math.min(d.width, d.depth) : 0);
}

/**
 * Puts one building of a design down at a point, as a prop of the design's
 * kind, size, colours and shape, turned along the nearest road (see
 * `roadTurnAt`). Nothing is added for a point that is not finite.
 */
export function addDesignedBuilding(doc: Document, d: BuildingDesign, at: Pt): { doc: Document; prop?: PropData } {
  if (!Number.isFinite(at.x) || !Number.isFinite(at.y)) return { doc };
  const { id, counters } = nextId(doc, "prop");
  const p = { x: Math.min(Math.max(at.x, 0), doc.size.width), y: Math.min(Math.max(at.y, 0), doc.size.height) };
  const prop: PropData = {
    id,
    kind: d.kind,
    x: p.x,
    y: p.y,
    width: d.width,
    height: d.depth,
    rotationDegrees: roadTurnAt(doc, p),
    blockHeight: d.height,
    color: d.roofColor,
    sideColor: d.wallColor,
  };
  const shape = shapeOf(d);
  if (shape !== undefined) prop.shape = shape;
  return { doc: { ...doc, props: [...doc.props, prop], counters }, prop };
}

const COLOUR = /^#[0-9a-f]{6}$/i;
const size = (v: unknown, low = DESIGN_MIN): v is number => typeof v === "number" && Number.isFinite(v) && v >= low && v <= DESIGN_MAX;

/**
 * A design read back from storage or from the page, when every field is
 * usable: a kind of the list, footprint and base height from `DESIGN_MIN` to
 * `DESIGN_MAX`, at most `MAX_BUILDING_TIERS` tiers each with an inset of 0 or
 * more and a height in range, a roof of the list, a spire height of 0 or in
 * range, and two colours written as #rrggbb. Undefined for anything else.
 */
export function checkDesign(value: unknown): BuildingDesign | undefined {
  if (typeof value !== "object" || value === null) return undefined;
  const v = value as Record<string, unknown>;
  if (typeof v["name"] !== "string" || (v["name"] as string).length > 40) return undefined;
  if (!DESIGN_KINDS.includes(v["kind"] as DesignKind) || !ROOFS.includes(v["roof"] as BuildingRoof)) return undefined;
  if (!size(v["width"]) || !size(v["depth"]) || !size(v["height"])) return undefined;
  if (!(v["spireHeight"] === 0 || size(v["spireHeight"]))) return undefined;
  if (typeof v["roofColor"] !== "string" || !COLOUR.test(v["roofColor"])) return undefined;
  if (typeof v["wallColor"] !== "string" || !COLOUR.test(v["wallColor"])) return undefined;
  const tiers = v["tiers"];
  if (!Array.isArray(tiers) || tiers.length > MAX_BUILDING_TIERS) return undefined;
  const checked: BuildingTier[] = [];
  for (const t of tiers) {
    if (typeof t !== "object" || t === null) return undefined;
    const inset = (t as Record<string, unknown>)["inset"];
    const height = (t as Record<string, unknown>)["height"];
    if (!(typeof inset === "number" && Number.isFinite(inset) && inset >= 0 && inset <= DESIGN_MAX) || !size(height, 0.5)) return undefined;
    checked.push({ inset, height });
  }
  return {
    name: v["name"] as string,
    kind: v["kind"] as DesignKind,
    width: v["width"] as number,
    depth: v["depth"] as number,
    height: v["height"] as number,
    tiers: checked,
    roof: v["roof"] as BuildingRoof,
    spireHeight: v["spireHeight"] as number,
    roofColor: v["roofColor"] as string,
    wallColor: v["wallColor"] as string,
  };
}
