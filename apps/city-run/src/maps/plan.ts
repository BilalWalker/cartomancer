// A map plan: everything a map author writes by hand (shore, streets,
// places, districts, parks, water, hills, woods). The build that turns a
// plan into the layout of a map file is in build-plan.ts; this module and
// the plan modules stay light, so the page can read a plan's size and shore
// without loading the build.
import type { PlaceData } from "@kit/index.js";

import type { Palette } from "../palette.js";
import { round1, smooth, type Point2 } from "./curve.js";
import type { FrontageProfile } from "./frontage.js";
import type { StreetPlan } from "./road-net.js";

export type XY = readonly [number, number];

export interface District {
  x: number;
  y: number;
  r: number;
  profile: FrontageProfile;
  /** Paved ground instead of grass, fading out towards the rim. */
  paved?: boolean;
}

export interface Blob {
  id: string;
  x: number;
  y: number;
  r: number;
}

export interface LandmarkBlock {
  x: number;
  y: number;
  w: number;
  d: number;
  /** Height in the tilted view; 0 or absent for a flat mark. */
  h: number;
  turn?: number;
  color: string;
  sideColor: string;
}

export interface Landmark {
  id: string;
  /** The circle kept free of generated buildings. */
  x: number;
  y: number;
  r: number;
  blocks?: readonly LandmarkBlock[];
  /** Flat shapes: a colour key of the plan's ground palette and a closed outline. */
  areas?: readonly { color: string; points: readonly XY[] }[];
  /** Rows of trees: from, to, and how many. */
  trees?: readonly { from: XY; to: XY; count: number; size?: number }[];
}

export interface MapPlan {
  id: string;
  /** The name shown in the map chooser. */
  name: string;
  world: { width: number; height: number };
  seed: number;
  /**
   * How the buildings are set down. "frontage" (the default): a row along
   * each side of every street. "blocks": every block the streets enclose is
   * cut into lots and each lot gets a building, so a block is full from edge
   * to edge; ground no street encloses stays open.
   */
  fill?: "frontage" | "blocks";
  palette: Palette;
  /**
   * Shore outlines; the first is the mainland. None: the land fills the world.
   * The lands listed in `builtLands` (by position; the mainland always) carry
   * buildings and the car may drive on them; the rest are scenery.
   */
  lands: readonly (readonly XY[])[];
  /** How many of the lands, counted from the first, are built on and driven on. Default 1. */
  builtLands?: number;
  /** Width of the sand inside the shore. */
  beach: number;
  streets: readonly StreetPlan[];
  /** Places, written near a street; the build moves each to the roadside. */
  places: readonly PlaceData[];
  /** Built-up areas. The first district that covers a spot gives its profile. */
  districts: readonly District[];
  parks: readonly Blob[];
  woods: readonly Blob[];
  /** Number of tree props scattered in the woods and parks. */
  trees: number;
  rivers: readonly { id: string; width: number; points: readonly XY[] }[];
  lakes: readonly { id: string; points: readonly XY[] }[];
  hills: readonly { id: string; points: readonly XY[] }[];
  /** Field patches: centre, size and turn in degrees. */
  fields: readonly { x: number; y: number; w: number; h: number; turn: number }[];
  /**
   * Trees in the open country: one about every `spacing` units along the
   * edges of each field (a share `gaps` of them left out, as in a hedgerow),
   * and `lone` more on their own in the meadows. None when absent.
   */
  openTrees?: { spacing: number; gaps: number; lone: number };
  /**
   * Shaped towers: true turns some tall buildings (see `TOWER_MIN_HEIGHT`)
   * into stepped towers, towers with a spire, or a tower on a podium. Absent:
   * every building stays one block.
   */
  towers?: boolean;
  /**
   * What grows in the fields: field i takes crop i modulo the list. Each names
   * the palette's ground colour of the field and, optionally, the one of rows
   * that run along the field's longer side. Absent: the fields alternate the
   * palette's fieldA and fieldB with no rows.
   */
  crops?: readonly { color: string; rows?: string }[];
  /**
   * Farmyards: every `every`-th field (from the first) gets a yard on the
   * side nearest a road, in the palette's `farmyard` colour, with a barn, a
   * shed and a tall store in the given colours. A yard that would touch a
   * road, water, a wood or a building is left out. None when absent.
   */
  farmyards?: {
    every: number;
    barn: { roof: string; walls: string };
    shed: { roof: string; walls: string };
    store: { roof: string; walls: string };
  };
  /** Wide beaches: sand blobs on the land, besides the sand along every shore. */
  beaches?: readonly Blob[];
  /** Which details the tilted views draw on this map's buildings. Default: all of them. */
  blockDetail?: { windows?: boolean; roofRim?: boolean; shadow?: boolean; outline?: boolean; roadShapes?: boolean; shading?: boolean; roofs?: boolean; facades?: boolean; trees?: boolean; hills?: boolean };
  /**
   * Hand-placed things: blocks with their own colours and heights, and flat
   * shapes of the ground. No generated building touches a landmark's circle.
   */
  landmarks?: readonly Landmark[];
  /** Light patches in the sea: sandbanks and reefs. */
  shoals?: readonly Blob[];
  /** Jetties from the shore into the water, with boats along them. */
  jetties: readonly { from: XY; to: XY; width: number; boats: number }[];
}

export const SHORE_STEP = 14;

export function toPoints(points: readonly XY[]): Point2[] {
  return points.map(([x, y]) => ({ x, y }));
}

export function rounded(points: readonly Point2[]): Point2[] {
  return points.map((p) => ({ x: round1(p.x), y: round1(p.y) }));
}

/** The smoothed shore of the plan's mainland; a rectangle around the world when it has no shore. */
export function mainland(plan: MapPlan): Point2[] {
  const first = plan.lands[0];
  if (first === undefined) {
    const { width, height } = plan.world;
    return [
      { x: 0, y: 0 },
      { x: width, y: 0 },
      { x: width, y: height },
      { x: 0, y: height },
    ];
  }
  const line = rounded(smooth(toPoints(first), SHORE_STEP, true));
  line.pop();
  return line;
}

/** Every smoothed shore outline of the plan, mainland first; one rectangle when it has no shore. */
export function landOutlines(plan: MapPlan): Point2[][] {
  if (plan.lands.length === 0) return [mainland(plan)];
  return plan.lands.map((land, i) => (i === 0 ? mainland(plan) : closedSmooth(land, SHORE_STEP)));
}

/** A wobbly closed outline around a blob, the same every time. */
export function blobOutline(blob: Blob, points = 14): Point2[] {
  const out: Point2[] = [];
  for (let k = 0; k < points; k += 1) {
    const angle = (k / points) * 2 * Math.PI;
    const r = blob.r * (1 + 0.14 * Math.sin(3 * angle + blob.x) + 0.09 * Math.sin(5 * angle + blob.y));
    out.push({ x: round1(blob.x + r * Math.cos(angle)), y: round1(blob.y + r * Math.sin(angle)) });
  }
  return out;
}

export function closedSmooth(points: readonly XY[], step: number): Point2[] {
  const line = rounded(smooth(toPoints(points), step, true));
  line.pop();
  return line;
}
