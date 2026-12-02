// Hero framing: close zoom and the Vehicle row. The camera is not limited to the map.
// Pure functions: no DOM, no clock. All projection maths is the kit's own
// (`createCamera`, `projectTilted`, `unprojectTilted`) at the Hero's real tilt.
import {
  DEFAULT_FULL_MAP_ZOOM_MAX,
  FIT_MARGIN_FRACTION,
  createCamera,
  isViewError,
  MAX_ZOOM,
  MIN_ZOOM,
  unprojectTilted,
} from "@kit/index.js";
import type { Camera, Point, PropData, ViewError } from "@kit/index.js";
import { largestBlockHeight } from "@kit/views/block-height.js";
import { tiltedFitCentre, tiltedFitZoom } from "@kit/views/tilted-fit.js";
import { HERO_VIEW_OPTIONS } from "../../../apps/city-run/src/views.js";

/** The tilt of the Hero's view, the one City Run's Hero options carry. */
export const HERO_TILT_DEGREES: number = HERO_VIEW_OPTIONS.tiltAngleDegrees;

/**
 * How many Block_Widths span the canvas width: 3 on a wide canvas, 1.4 on a
 * phone, a straight line between 400 and 900 CSS pixels. A narrow canvas is
 * tall, so at the same count it would look much further into the city and
 * have far more buildings to draw each frame; these counts keep the Hero's
 * frame at one screen refresh at both sizes (measured, see hero-round-report).
 */
export const HERO_BLOCKS_WIDE = 3;
export const HERO_BLOCKS_NARROW = 1.4;
const WIDE_FROM_PX = 900;
const NARROW_UNTIL_PX = 400;

export function heroBlocksAcross(canvasWidthPx: number): number {
  if (!(canvasWidthPx > NARROW_UNTIL_PX)) return HERO_BLOCKS_NARROW;
  if (canvasWidthPx >= WIDE_FROM_PX) return HERO_BLOCKS_WIDE;
  const share = (canvasWidthPx - NARROW_UNTIL_PX) / (WIDE_FROM_PX - NARROW_UNTIL_PX);
  return HERO_BLOCKS_NARROW + share * (HERO_BLOCKS_WIDE - HERO_BLOCKS_NARROW);
}

/** The Vehicle is drawn at this share of the canvas height. */
export const HERO_ROW_FRACTION = 0.6;

/** The Follow_Range: the canvas width spans between these many Block_Widths (Requirement 1.9). */
export const FOLLOW_BLOCKS_MIN = 1.2;
export const FOLLOW_BLOCKS_MAX = 4.5;

/** The Vehicle_Row band, as shares of the canvas height (Requirement 2.4). */
export const HERO_ROW_MIN = 0.55;
export const HERO_ROW_MAX = 0.65;

export interface CanvasSize {
  width: number;
  height: number;
}

export interface MapBounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

interface MapLike {
  nodes: readonly { id?: string; x: number; y: number }[];
  roads?: readonly { fromNodeId: string; toNodeId: string }[];
}

interface MapBoundsSource {
  nodes: readonly { x: number; y: number }[];
  roads: readonly { width: number }[];
  blockedAreas: readonly { polygon: readonly { x: number; y: number }[] }[];
  places?: readonly { x: number; y: number }[];
  props?: readonly { x: number; y: number; width: number; height: number }[];
}

function medianOf(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  return sorted.length % 2 === 1 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
}

/**
 * The Block_Width in world units: the median length of a street between two
 * neighbouring crossings. A crossing is a node where three or more roads
 * meet; a street may be a chain of short pieces through nodes with exactly
 * two roads, as on a map with curving streets, and its length is the sum of
 * its pieces. Undefined when the map has no street between two crossings.
 */
export function blockWidthWorld(map: MapLike): number | undefined {
  const roads = map.roads ?? [];
  const at = new Map<string, { x: number; y: number }>();
  for (const n of map.nodes) if (n.id !== undefined) at.set(n.id, n);
  const next = new Map<string, string[]>();
  const link = (a: string, b: string): void => {
    const list = next.get(a);
    if (list) list.push(b);
    else next.set(a, [b]);
  };
  for (const r of roads) {
    if (!at.has(r.fromNodeId) || !at.has(r.toNodeId)) continue;
    link(r.fromNodeId, r.toNodeId);
    link(r.toNodeId, r.fromNodeId);
  }
  const isCrossing = (id: string): boolean => (next.get(id)?.length ?? 0) >= 3;
  const lengths: number[] = [];
  for (const [start, neighbours] of next) {
    if (!isCrossing(start)) continue;
    for (const first of neighbours) {
      let previous = start;
      let current = first;
      let length = 0;
      // Walk through the two-road nodes until the next crossing or a dead end.
      for (let steps = 0; steps <= roads.length; steps += 1) {
        const a = at.get(previous)!;
        const b = at.get(current)!;
        length += Math.hypot(b.x - a.x, b.y - a.y);
        const onward = next.get(current)!;
        if (onward.length !== 2) break;
        const following = onward[0] === previous ? onward[1]! : onward[0]!;
        previous = current;
        current = following;
      }
      // Each street is met from both of its crossings; count it once.
      if (isCrossing(current) && start < current && Number.isFinite(length) && length > 0) lengths.push(length);
    }
  }
  return lengths.length === 0 ? undefined : medianOf(lengths);
}

/**
 * The box that holds every node (widened by half a road), every blocked-area corner, every
 * place and every prop (widened by half its diagonal), as the kit's own extent does. Props
 * matter on a map whose shore is marked by trees beyond the outermost street.
 */
export function mapBoundsOf(map: MapBoundsSource): MapBounds | undefined {
  const box: MapBounds = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
  const add = (x: number, y: number, reach = 0): void => {
    box.minX = Math.min(box.minX, x - reach);
    box.maxX = Math.max(box.maxX, x + reach);
    box.minY = Math.min(box.minY, y - reach);
    box.maxY = Math.max(box.maxY, y + reach);
  };
  let halfRoad = 0;
  for (const road of map.roads) if (Number.isFinite(road.width)) halfRoad = Math.max(halfRoad, road.width / 2);
  for (const node of map.nodes) add(node.x, node.y, halfRoad);
  for (const area of map.blockedAreas) for (const p of area.polygon) add(p.x, p.y);
  for (const place of map.places ?? []) add(place.x, place.y);
  for (const prop of map.props ?? []) add(prop.x, prop.y, Math.hypot(prop.width, prop.height) / 2);
  return Number.isFinite(box.minX) ? box : undefined;
}

/**
 * The zoom (CSS pixels per world unit) at which the canvas width spans
 * `blocks` Block_Widths, held within the kit's zoom limits. Undefined for a
 * canvas width or Block_Width that is not above 0.
 */
export function zoomForBlocks(
  canvasWidthPx: number,
  blockWidth: number,
  blocks = heroBlocksAcross(canvasWidthPx),
): number | undefined {
  if (!(canvasWidthPx > 0) || !(blockWidth > 0) || !(blocks > 0)) return undefined;
  const zoom = canvasWidthPx / (blocks * blockWidth);
  if (!Number.isFinite(zoom)) return undefined;
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom));
}

/**
 * The camera the kit's tilted full map opens with: the fit of the map bounds into the canvas
 * (the same `tiltedFitZoom` and `tiltedFitCentre` the view uses, with the tallest block as
 * lift). The map bounds here are worked out from the map data and not read from the view's
 * spatial index, so the result can differ from the view's own by a small share (under 2% in zoom):
 * it only seeds the first move, and the view is read back afterwards. Undefined for a map
 * without bounds or a canvas without size.
 */
export function fitCameraFor(
  map: MapBoundsSource & { props: readonly PropData[] },
  size: CanvasSize,
): Camera | undefined {
  const bounds = mapBoundsOf(map);
  if (bounds === undefined || !(size.width > 0) || !(size.height > 0)) return undefined;
  const lift = largestBlockHeight(map.props, {});
  const raw = tiltedFitZoom(bounds, HERO_TILT_DEGREES, size.width, size.height, FIT_MARGIN_FRACTION, MAX_ZOOM, lift);
  const zoom = Math.min(Math.max(raw, MIN_ZOOM), DEFAULT_FULL_MAP_ZOOM_MAX);
  const centre = tiltedFitCentre(bounds, HERO_TILT_DEGREES, zoom, size.width, size.height, lift);
  const camera = cameraAt(centre, zoom, size);
  return isViewError(camera) ? undefined : camera;
}

function cameraAt(centre: Point, zoom: number, size: CanvasSize, rotationDegrees = 0): Camera | ViewError {
  return createCamera({
    centerX: centre.x,
    centerY: centre.y,
    zoom,
    rotationDegrees,
    viewportWidth: size.width,
    viewportHeight: size.height,
  });
}

/**
 * The camera that draws the Vehicle at the horizontal centre and at `rowFraction`
 * of the canvas height under the kit's tilted projection. The camera looks ahead
 * of the Vehicle, so its centre lies behind it.
 */
export function cameraFor(
  vehicle: Point,
  zoom: number,
  canvasSize: CanvasSize,
  rowFraction = HERO_ROW_FRACTION,
): Camera | ViewError {
  const origin = cameraAt({ x: 0, y: 0 }, zoom, canvasSize);
  if (isViewError(origin)) return origin;
  const offset = unprojectTilted(
    { x: canvasSize.width / 2, y: rowFraction * canvasSize.height },
    HERO_TILT_DEGREES,
    origin,
  );
  if (isViewError(offset)) return offset;
  return cameraAt({ x: vehicle.x - offset.x, y: vehicle.y - offset.y }, zoom, canvasSize);
}
