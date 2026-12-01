// The zoom at which the City Run full map opens. Pure: no canvas, no DOM.
//
// The kit fits the whole city inside the canvas, which leaves empty bands
// around a small city. This file works out how much further to zoom in, after
// that fit, so that the city's extent, seen from the player under the tilt,
// reaches every edge of the canvas.
//
// The kit does not export its tilted fit zoom and its full-map handle has no
// camera getter, so both zooms are found here by bisection with the kit's
// own `createCamera` and `projectTilted`. The fit repeats the kit's rule (the
// extent raised by the tallest block, centred with equal space above and
// below, inside the margin); the cover uses the ground corners seen from the
// player. The extent is worked out by the caller and can differ a little from
// the kit's own, so the browser check measures the outcome.
import {
  createCamera,
  FIT_MARGIN_FRACTION,
  isViewError,
  MAX_ZOOM,
  MIN_ZOOM,
  projectTilted,
  unprojectTilted,
} from "@kit/index.js";
import type { Camera } from "@kit/index.js";

export interface OpenZoomExtent {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

export interface OpenZoomInput {
  viewportWidth: number;
  viewportHeight: number;
  extent: OpenZoomExtent;
  /** The player's position, inside the extent. The camera is centred on it. */
  centre: { x: number; y: number };
  tiltAngleDegrees: number;
  /** The tallest block, in world units; the kit's fit keeps the block tops inside the margin too. Default 0. */
  liftWorldUnits?: number;
}

/** The most the opening zoom may exceed the fit zoom, as in the kit's own fit search. */
export const MAX_OPEN_FACTOR = 16;

/** Zoom search steps: over a bracket of at most 2^8 that leaves an error below one part in 10^8. */
const STEPS = 34;
/** Steps of the centre search, as many as the kit's own fit uses. */
const CENTRE_STEPS = 40;

interface ScreenBox {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

/**
 * The screen box of the extent's corners on the ground and, when `lift` is above 0, raised by `lift`,
 * for a north-up camera on `centre`; undefined when a corner is too near the viewer.
 */
function boxAt(
  input: OpenZoomInput,
  zoom: number,
  centre: { x: number; y: number } = input.centre,
  lift = 0,
): ScreenBox | undefined {
  const camera = createCamera({
    centerX: centre.x,
    centerY: centre.y,
    zoom,
    rotationDegrees: 0,
    viewportWidth: input.viewportWidth,
    viewportHeight: input.viewportHeight,
  });
  if (isViewError(camera)) return undefined;
  const box: ScreenBox = { minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity };
  const { extent } = input;
  for (const x of [extent.minX, extent.maxX]) {
    for (const y of [extent.minY, extent.maxY]) {
      for (const h of lift > 0 ? [0, lift] : [0]) {
        const p = projectTilted({ x, y }, h, input.tiltAngleDegrees, camera as Camera);
        if (isViewError(p)) return undefined;
        box.minX = Math.min(box.minX, p.x);
        box.maxX = Math.max(box.maxX, p.x);
        box.minY = Math.min(box.minY, p.y);
        box.maxY = Math.max(box.maxY, p.y);
      }
    }
  }
  return box;
}

/** Bisects on the logarithm of the zoom for the edge between `false` at `lo` and `true` at `hi`. */
function bisect(test: (zoom: number) => boolean, lo: number, hi: number): number {
  let a = Math.log(lo);
  let b = Math.log(hi);
  for (let i = 0; i < STEPS; i++) {
    const mid = (a + b) / 2;
    if (test(Math.exp(mid))) b = mid;
    else a = mid;
  }
  return Math.exp(b);
}

function finitePositive(value: number): boolean {
  return Number.isFinite(value) && value > 0;
}

/** The two zooms the factor is made from. `cover` is at least `fit`. */
export interface OpeningZooms {
  /** The kit's fit zoom: the largest zoom at which the raised extent, centred, lies inside the margin. */
  fit: number;
  /** The smallest zoom at which the projected extent, from the player, reaches all four canvas edges. */
  cover: number;
  /** True when no zoom up to the cap covers the canvas; `cover` is then the highest zoom tried. */
  capped: boolean;
}

/** Both zooms, or undefined when the input cannot be used. */
export function openingZooms(input: OpenZoomInput): OpeningZooms | undefined {
  const { viewportWidth: width, viewportHeight: height, extent } = input;
  if (![width, height, input.centre.x, input.centre.y, input.tiltAngleDegrees].every(Number.isFinite)) return undefined;
  const w = extent.maxX - extent.minX;
  const h = extent.maxY - extent.minY;
  if (!finitePositive(w) || !finitePositive(h)) return undefined;
  if (boxAt(input, MIN_ZOOM) === undefined) return undefined;

  const mx = FIT_MARGIN_FRACTION * width;
  const my = FIT_MARGIN_FRACTION * height;

  // Fit, as the kit does it: the largest zoom at which the extent, raised by the tallest block and
  // centred with equal space above and below, lies inside the margin.
  const lift = Math.max(0, Number.isFinite(input.liftWorldUnits) ? (input.liftWorldUnits as number) : 0);
  const fitCentreX = (extent.minX + extent.maxX) / 2;
  const fittedBox = (zoom: number): ScreenBox | undefined => {
    const reach = (4 * height) / zoom;
    let lo = extent.minY - reach;
    let hi = extent.maxY + reach;
    for (let i = 0; i < CENTRE_STEPS; i++) {
      const mid = (lo + hi) / 2;
      const box = boxAt(input, zoom, { x: fitCentreX, y: mid }, lift);
      // A box that cannot be placed lies too near the viewer: it is too low on the screen.
      const gap = box === undefined ? Infinity : box.minY + box.maxY - height;
      if (gap > 0) lo = mid;
      else hi = mid;
    }
    return boxAt(input, zoom, { x: fitCentreX, y: (lo + hi) / 2 }, lift);
  };
  const tooBig = (zoom: number): boolean => {
    const box = fittedBox(zoom);
    return box === undefined || box.minX < mx || box.maxX > width - mx || box.minY < my || box.maxY > height - my;
  };
  // The search starts from the flat fit, as the kit's does: under tilt the fit lies within 16 times either way.
  const usable = 1 - 2 * FIT_MARGIN_FRACTION;
  const flat = Math.min((width * usable) / w, (height * usable) / h);
  let lo = Math.max(MIN_ZOOM, flat / MAX_OPEN_FACTOR);
  const hi = Math.min(MAX_ZOOM, flat * MAX_OPEN_FACTOR);
  if (tooBig(lo)) {
    if (tooBig(MIN_ZOOM)) return undefined;
    lo = MIN_ZOOM;
  }
  const fitZoom = tooBig(hi) ? bisect(tooBig, lo, hi) : hi;

  // Cover: the smallest zoom at which the ground seen by the canvas, from the player, lies inside the extent.
  // The canvas corners, back on the ground, span that ground; the extent is a box, so the four corners decide.
  const ceiling = Math.min(MAX_ZOOM, fitZoom * MAX_OPEN_FACTOR);
  const capped = !coversCanvas(input, ceiling);
  // A player at the edge of the extent sees ground outside it at every zoom: the zoom is then capped.
  const coverZoom = capped ? ceiling : bisect((zoom) => coversCanvas(input, zoom), Math.max(MIN_ZOOM, fitZoom / 2), ceiling);
  return { fit: fitZoom, cover: Math.max(coverZoom, fitZoom), capped };
}

/** True when the four canvas corners, unprojected from the player at this zoom, lie inside the extent. */
export function coversCanvas(input: OpenZoomInput, zoom: number): boolean {
  const camera = createCamera({
    centerX: input.centre.x,
    centerY: input.centre.y,
    zoom,
    rotationDegrees: 0,
    viewportWidth: input.viewportWidth,
    viewportHeight: input.viewportHeight,
  });
  if (isViewError(camera)) return false;
  const { extent } = input;
  for (const x of [0, input.viewportWidth]) {
    for (const y of [0, input.viewportHeight]) {
      const ground = unprojectTilted({ x, y }, input.tiltAngleDegrees, camera as Camera);
      if (isViewError(ground)) return false;
      if (ground.x < extent.minX || ground.x > extent.maxX || ground.y < extent.minY || ground.y > extent.maxY) {
        return false;
      }
    }
  }
  return true;
}

/**
 * The factor, from 1 to `MAX_OPEN_FACTOR`, by which to zoom in after the kit's
 * fit so that the extent, seen from the player, reaches all four canvas edges.
 * It is 1 when the input cannot be used (the map then stays as the kit fits it).
 */
export function openingZoomFactor(input: OpenZoomInput): number {
  return factorFromZooms(openingZooms(input));
}

/** The factor of `openingZoomFactor` from zooms already found; 1 for undefined. */
export function factorFromZooms(zooms: OpeningZooms | undefined): number {
  if (zooms === undefined) return 1;
  const factor = zooms.cover / zooms.fit;
  return Math.min(Math.max(factor, 1), MAX_OPEN_FACTOR);
}
