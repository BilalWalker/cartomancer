import { createCamera, isViewError, projectTilted } from "@kit/index.js";

interface XY {
  x: number;
  y: number;
}

export interface VehicleOffsetDeps {
  /**
   * Asks the view what world point lies under a screen point (CSS pixels) without setting a
   * destination. Returns undefined when the view gives no ground point there (a place marker
   * is under the point, no road is near, or the point is above the horizon).
   */
  groundAt(screen: XY): XY | undefined;
  /** CSS size of the canvas. */
  size(): { width: number; height: number };
  /** The vehicle's world position, or undefined before the first frame. */
  vehicle(): XY | undefined;
  /** The tilt angle the view was mounted with. */
  tiltAngleDegrees: number;
}

/** Row of the camera centre as a share of the viewport height in the tilted view (kit: PLAYER_ROW_FRACTION). */
const CENTRE_ROW_FRACTION = 0.75;
/** Distance between the two probe points, in CSS pixels. */
const PROBE_SPACING_PX = 100;

/**
 * The kit's full-map handle does not expose its camera. This rebuilds it from two probes:
 * the tilted view puts the camera centre at (width / 2, 0.75 * height), so the ground point
 * under that pixel is the camera centre, and the ground point 100 px to its right, on the same
 * row, lies 100 / zoom world units east of it. The north-up camera (rotation 0) is then
 * rebuilt with `createCamera` and the vehicle is projected with the kit's `projectTilted`.
 *
 * The returned offset is the vehicle's screen position minus the point where `follow()` puts it
 * (the camera centre pixel). It is undefined when a probe finds no ground point; the camera
 * return then ends the glide with `follow()` at once, which is the kit's own recentring.
 * Each call makes two probes, and probes run only while a glide runs.
 */
export function createVehicleOffset(deps: VehicleOffsetDeps): () => XY | undefined {
  return () => {
    const vehicle = deps.vehicle();
    if (vehicle === undefined) return undefined;
    const { width, height } = deps.size();
    const centre = { x: width / 2, y: CENTRE_ROW_FRACTION * height };
    const a = deps.groundAt(centre);
    const b = deps.groundAt({ x: centre.x + PROBE_SPACING_PX, y: centre.y });
    if (a === undefined || b === undefined) return undefined;
    const spanWorld = b.x - a.x;
    if (!(spanWorld > 0)) return undefined;
    const camera = createCamera({
      centerX: a.x,
      centerY: a.y,
      zoom: PROBE_SPACING_PX / spanWorld,
      viewportWidth: width,
      viewportHeight: height,
    });
    if (isViewError(camera)) return undefined;
    const screen = projectTilted(vehicle, 0, deps.tiltAngleDegrees, camera);
    if (isViewError(screen)) return undefined;
    return { x: screen.x - centre.x, y: screen.y - centre.y };
  };
}
