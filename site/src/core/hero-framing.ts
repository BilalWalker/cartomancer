// Hero framing: close zoom, vehicle row and the no-empty-ground clamp.
// Pure functions: no DOM, no clock. All projection maths is the kit's own
// (`createCamera`, `projectTilted`, `unprojectTilted`) at the Hero's real tilt.
import { createCamera, isViewError, MAX_ZOOM, MIN_ZOOM, unprojectTilted } from "@kit/index.js";
import type { Camera, Point, ViewError } from "@kit/index.js";
import { HERO_VIEW_OPTIONS } from "../../../apps/city-run/src/views.js";

/** The tilt of the Hero's view, the one City Run's Hero options carry. */
export const HERO_TILT_DEGREES: number = HERO_VIEW_OPTIONS.tiltAngleDegrees;

/** How many Block_Widths span the canvas width. */
export const HERO_BLOCKS_ACROSS = 4;

/** The Vehicle is drawn at this share of the canvas height. */
export const HERO_ROW_FRACTION = 0.6;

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
  nodes: readonly { x: number; y: number }[];
}

interface MapBoundsSource extends MapLike {
  roads: readonly { width: number }[];
  blockedAreas: readonly { polygon: readonly { x: number; y: number }[] }[];
}

function medianOf(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  return sorted.length % 2 === 1 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
}

function gapsOf(coordinates: number[]): number[] {
  const distinct = [...new Set(coordinates)].sort((a, b) => a - b);
  const gaps: number[] = [];
  for (let i = 1; i < distinct.length; i += 1) gaps.push(distinct[i]! - distinct[i - 1]!);
  return gaps;
}

/**
 * The Block_Width in world units: the median distance between neighbouring
 * parallel road nodes, that is the gaps between neighbouring distinct node
 * columns and node rows. Undefined when the map has no two such nodes.
 */
export function blockWidthWorld(map: MapLike): number | undefined {
  const gaps = [...gapsOf(map.nodes.map((n) => n.x)), ...gapsOf(map.nodes.map((n) => n.y))].filter(
    (gap) => Number.isFinite(gap) && gap > 0,
  );
  return gaps.length === 0 ? undefined : medianOf(gaps);
}

/** The box that holds every node (widened by half a road), and every blocked-area corner. */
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
  blocks = HERO_BLOCKS_ACROSS,
): number | undefined {
  if (!(canvasWidthPx > 0) || !(blockWidth > 0) || !(blocks > 0)) return undefined;
  const zoom = canvasWidthPx / (blocks * blockWidth);
  if (!Number.isFinite(zoom)) return undefined;
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom));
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

/** The four world corners of the canvas on the ground, relative to the camera centre. */
function cornerOffsets(zoom: number, rotationDegrees: number, size: CanvasSize): Point[] | ViewError {
  const origin = createCamera({
    centerX: 0,
    centerY: 0,
    zoom,
    rotationDegrees,
    viewportWidth: size.width,
    viewportHeight: size.height,
  });
  if (isViewError(origin)) return origin;
  const corners: Point[] = [
    { x: 0, y: 0 },
    { x: size.width, y: 0 },
    { x: size.width, y: size.height },
    { x: 0, y: size.height },
  ];
  const result: Point[] = [];
  for (const corner of corners) {
    const world = unprojectTilted(corner, HERO_TILT_DEGREES, origin);
    if (isViewError(world)) return world;
    result.push(world);
  }
  return result;
}

function extentOf(points: Point[]): { minX: number; maxX: number; minY: number; maxY: number } {
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  return { minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys) };
}

/** Margin on the zoom limit so rounding cannot leave the quad a hair wider than the map. */
const ZOOM_MARGIN = 1 + 1e-9;

/**
 * Keeps the visible ground quad (the four canvas corners unprojected through
 * the tilted projection) inside the map bounds. First it limits the zoom-out so
 * the quad is no wider and no taller than the bounds, then it moves the centre
 * to the nearest position at which every corner is inside. The canvas size
 * replaces the camera's own viewport size.
 *
 * Limit: when the bounds are so small that the quad would need a zoom above the
 * kit's maximum (1000), no camera can satisfy the rule and a ViewError comes back.
 */
export function clampCamera(
  camera: Camera,
  canvasSize: CanvasSize,
  mapBounds: MapBounds,
): Camera | ViewError {
  const unit = cornerOffsets(1, camera.rotationDegrees, canvasSize);
  if (isViewError(unit)) return unit;
  const unitBox = extentOf(unit);
  const boundsWidth = mapBounds.maxX - mapBounds.minX;
  const boundsHeight = mapBounds.maxY - mapBounds.minY;
  const needed = Math.max(
    MIN_ZOOM,
    ((unitBox.maxX - unitBox.minX) / boundsWidth) * ZOOM_MARGIN,
    ((unitBox.maxY - unitBox.minY) / boundsHeight) * ZOOM_MARGIN,
  );
  if (!(needed <= MAX_ZOOM)) {
    return {
      message: "The map is too small for the view: its ground cannot fill the canvas even at the largest zoom.",
      field: "map bounds",
    };
  }
  const zoom = Math.max(camera.zoom, needed);
  const offsets = cornerOffsets(zoom, camera.rotationDegrees, canvasSize);
  if (isViewError(offsets)) return offsets;
  const box = extentOf(offsets);
  const fit = (low: number, high: number, value: number): number =>
    low > high ? (low + high) / 2 : Math.min(high, Math.max(low, value));
  const centerX = fit(mapBounds.minX - box.minX, mapBounds.maxX - box.maxX, camera.centerX);
  const centerY = fit(mapBounds.minY - box.minY, mapBounds.maxY - box.maxY, camera.centerY);
  return cameraAt({ x: centerX, y: centerY }, zoom, canvasSize, camera.rotationDegrees);
}

/** The visible ground quad of a camera in world units (top left, top right, bottom right, bottom left). */
export function visibleQuad(camera: Camera): Point[] | ViewError {
  const quad: Point[] = [];
  for (const corner of [
    { x: 0, y: 0 },
    { x: camera.viewportWidth, y: 0 },
    { x: camera.viewportWidth, y: camera.viewportHeight },
    { x: 0, y: camera.viewportHeight },
  ]) {
    const world = unprojectTilted(corner, HERO_TILT_DEGREES, camera);
    if (isViewError(world)) return world;
    quad.push(world);
  }
  return quad;
}
