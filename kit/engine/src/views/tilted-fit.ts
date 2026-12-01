// Fit for the tilted full map. The flat fit puts the extent in the viewport
// under the flat camera; under the Perspective_Projection the same zoom lets
// the near edge grow past the bottom of the viewport, so the fit is solved
// again under the tilt. The Fitted_Extent is the four corners of the extent
// on the ground plus the same four corners raised by the greatest block
// height, so the tops of the tallest blocks stay inside the margin too. The
// largest zoom at which that shape lies inside the margin is found, with the
// centre chosen so that the space above and below is equal. Pure logic, no
// canvas.
//
// The projection here repeats the arithmetic of `projectTilted` for a north-up
// camera, with the focal distance and the tilt worked out once per call; the
// tests compare the result with `projectTilted` itself.

import type { Point } from "./camera.js";
import {
  focalDistanceFor,
  NEAR_CLIP_FRACTION,
  PLAYER_ROW_FRACTION,
} from "./tilted-projection.js";
import { isViewError } from "./view-errors.js";
import type { Bounds } from "./visible-set.js";

const LOWEST_ZOOM = 0.001;
const CENTRE_STEPS = 40;
const ZOOM_STEPS = 40;

/** The screen box that holds the Fitted_Extent, in CSS pixels. */
export interface ScreenBox {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

/** The corner heights of the Fitted_Extent: the ground, and the greatest block height when above 0. */
function cornerHeights(lift: number): number[] {
  return lift > 0 ? [0, lift] : [0];
}

/**
 * The screen box of the Fitted_Extent for a north-up camera centred on
 * (`centerX`, `centerY`), or undefined when a corner is too near the viewer to
 * be placed.
 */
export function fittedScreenBox(
  extent: Bounds,
  lift: number,
  tiltAngleDegrees: number,
  centerX: number,
  centerY: number,
  zoom: number,
  width: number,
  height: number,
): ScreenBox | undefined {
  const f = focalDistanceFor(tiltAngleDegrees, height);
  if (isViewError(f)) return undefined;
  const radians = (tiltAngleDegrees * Math.PI) / 180;
  const sin = Math.sin(radians);
  const cos = Math.cos(radians);
  const row = PLAYER_ROW_FRACTION * height;
  const halfW = width / 2;
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const x of [extent.minX, extent.maxX]) {
    for (const y of [extent.minY, extent.maxY]) {
      const X = (x - centerX) * zoom;
      const g = -(y - centerY) * zoom;
      const z = f + g * cos;
      if (!(z >= NEAR_CLIP_FRACTION * f)) return undefined;
      const sx = halfW + (f * X) / z;
      for (const h of cornerHeights(lift)) {
        const sy = row - (f * (g * sin + h * zoom * cos)) / z;
        minX = Math.min(minX, sx);
        maxX = Math.max(maxX, sx);
        minY = Math.min(minY, sy);
        maxY = Math.max(maxY, sy);
      }
    }
  }
  return { minX, maxX, minY, maxY };
}

/**
 * The centre that puts the Fitted_Extent halfway between the top and the
 * bottom of the viewport at this zoom, with the extent centred across.
 */
export function tiltedFitCentre(
  extent: Bounds,
  tiltAngleDegrees: number,
  zoom: number,
  width: number,
  height: number,
  lift = 0,
): Point {
  const centerX = (extent.minX + extent.maxX) / 2;
  const reach = (4 * height) / zoom;
  let lo = extent.minY - reach;
  let hi = extent.maxY + reach;
  for (let i = 0; i < CENTRE_STEPS; i++) {
    const mid = (lo + hi) / 2;
    const box = fittedScreenBox(extent, lift, tiltAngleDegrees, centerX, mid, zoom, width, height);
    // A box that cannot be placed lies too near the viewer: it is too low on the screen.
    const gap = box === undefined ? Infinity : box.minY + box.maxY - height;
    if (gap > 0) lo = mid;
    else hi = mid;
  }
  return { x: centerX, y: (lo + hi) / 2 };
}

/**
 * The largest zoom, not above `zoomCeiling`, at which the Fitted_Extent lies
 * inside the margin (a fraction of the viewport on each side) under the tilt.
 */
export function tiltedFitZoom(
  extent: Bounds,
  tiltAngleDegrees: number,
  width: number,
  height: number,
  marginFraction: number,
  zoomCeiling: number,
  lift = 0,
): number {
  const fits = (zoom: number): boolean => {
    const centre = tiltedFitCentre(extent, tiltAngleDegrees, zoom, width, height, lift);
    const box = fittedScreenBox(extent, lift, tiltAngleDegrees, centre.x, centre.y, zoom, width, height);
    if (box === undefined) return false;
    const mx = marginFraction * width;
    const my = marginFraction * height;
    return box.minX >= mx && box.maxX <= width - mx && box.minY >= my && box.maxY <= height - my;
  };
  if (fits(zoomCeiling)) return zoomCeiling;
  let lo = LOWEST_ZOOM;
  let hi = zoomCeiling;
  if (!fits(lo)) return lo;
  for (let i = 0; i < ZOOM_STEPS; i++) {
    const mid = Math.sqrt(lo * hi);
    if (fits(mid)) lo = mid;
    else hi = mid;
  }
  return lo;
}
