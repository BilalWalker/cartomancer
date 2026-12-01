// Fit for the tilted full map. The flat fit puts the extent in the viewport
// under the flat camera; under the Perspective_Projection the same zoom lets
// the near edge grow past the bottom of the viewport, so the fit is solved
// again with `projectTilted`: the largest zoom at which the four corners of
// the extent, on the ground, lie inside the margin, with the centre chosen so
// that the space above and below is equal. Pure logic, no canvas.

import type { Camera, Point } from "./camera.js";
import { projectTilted } from "./tilted-projection.js";
import { isViewError } from "./view-errors.js";
import type { Bounds } from "./visible-set.js";

const LOWEST_ZOOM = 0.001;
const CENTRE_STEPS = 60;
const ZOOM_STEPS = 50;

/** The camera of a north-up view of the given size, centred on a world point. */
function cameraAt(centerX: number, centerY: number, zoom: number, width: number, height: number): Camera {
  return { centerX, centerY, zoom, rotationDegrees: 0, viewportWidth: width, viewportHeight: height };
}

/** The screen box of the extent corners, or undefined when a corner cannot be placed. */
function screenBox(
  extent: Bounds,
  camera: Camera,
  tiltAngleDegrees: number,
): { minX: number; maxX: number; minY: number; maxY: number } | undefined {
  const corners: Point[] = [
    { x: extent.minX, y: extent.minY },
    { x: extent.maxX, y: extent.minY },
    { x: extent.maxX, y: extent.maxY },
    { x: extent.minX, y: extent.maxY },
  ];
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const corner of corners) {
    const s = projectTilted(corner, 0, tiltAngleDegrees, camera);
    if (isViewError(s)) return undefined;
    minX = Math.min(minX, s.x);
    maxX = Math.max(maxX, s.x);
    minY = Math.min(minY, s.y);
    maxY = Math.max(maxY, s.y);
  }
  return { minX, maxX, minY, maxY };
}

/**
 * The centre that puts the extent halfway between the top and the bottom of
 * the viewport at this zoom, with the extent centred across.
 */
export function tiltedFitCentre(
  extent: Bounds,
  tiltAngleDegrees: number,
  zoom: number,
  width: number,
  height: number,
): Point {
  const centerX = (extent.minX + extent.maxX) / 2;
  const reach = (4 * height) / zoom;
  let lo = extent.minY - reach;
  let hi = extent.maxY + reach;
  for (let i = 0; i < CENTRE_STEPS; i++) {
    const mid = (lo + hi) / 2;
    const box = screenBox(extent, cameraAt(centerX, mid, zoom, width, height), tiltAngleDegrees);
    // A box that cannot be placed lies too near the viewer: it is too low on the screen.
    const gap = box === undefined ? Infinity : box.minY + box.maxY - height;
    if (gap > 0) lo = mid;
    else hi = mid;
  }
  return { x: centerX, y: (lo + hi) / 2 };
}

/**
 * The largest zoom, not above `zoomCeiling`, at which the extent lies inside
 * the margin (a fraction of the viewport on each side) under the tilt.
 */
export function tiltedFitZoom(
  extent: Bounds,
  tiltAngleDegrees: number,
  width: number,
  height: number,
  marginFraction: number,
  zoomCeiling: number,
): number {
  const fits = (zoom: number): boolean => {
    const centre = tiltedFitCentre(extent, tiltAngleDegrees, zoom, width, height);
    const box = screenBox(extent, cameraAt(centre.x, centre.y, zoom, width, height), tiltAngleDegrees);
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
