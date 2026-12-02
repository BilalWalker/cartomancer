// The Hero's camera. The kit's full-map handle has no camera read-back and its `follow()`
// centres the Vehicle, so the Hero keeps its own copy of the camera, moves the kit's camera
// with `pan` and `zoomAt` only, and never calls `follow()` (a `pan` also ends the kit's own
// follow mode). Every move goes through `clampCamera`, so no ground outside the map is shown.
// The copy is read again from the view (two ground probes on the camera-centre row) after the
// visitor's input, after a resize, once after mounting and every RESYNC_FRAMES frames.
// This module reads no clock.
import { createCamera, isViewError, PLAYER_SCREEN_FRACTION, projectTilted, unprojectTilted } from "@kit/index.js";
import type { Camera, Point } from "@kit/index.js";
import {
  HERO_ROW_FRACTION,
  HERO_TILT_DEGREES,
  cameraFor,
  clampCamera,
  zoomForBlocks,
} from "../core/hero-framing.js";
import type { CanvasSize, MapBounds } from "../core/hero-framing.js";

/** The part of the kit's FullMapHandle the Hero camera moves the view with. */
export interface HeroCameraHandle {
  pan?(dx: number, dy: number, from?: Point): unknown;
  zoomAt?(anchor: Point, factor: number): unknown;
}

export interface HeroCameraDeps {
  handle: HeroCameraHandle;
  /** CSS size of the canvas, or undefined while it has none. */
  size(): CanvasSize | undefined;
  /** The Vehicle's world position. */
  vehicle(): Point;
  /** The ground point under a screen point, found without side effects, or undefined. */
  groundAt(screen: Point): Point | undefined;
  /** The City_Map bounds; without them the camera is framed but not clamped. */
  bounds: MapBounds | undefined;
  /** The Block_Width in world units; without it the zoom is left as the view has it. */
  blockWidth: number | undefined;
}

export interface HeroCamera {
  /** Once per frame: reads the view when needed, frames the Vehicle, keeps the ground inside the map. */
  frame(): void;
  /** The visitor moved or zoomed the camera: stop framing, read the camera again, keep it inside the map. */
  visitorInput(): void;
  /** Frame the Vehicle again from the next frame. */
  followNow(): void;
  /** The canvas changed size: the view fitted itself again, so zoom and frame again. */
  resized(): void;
  /** A clamped pan by a screen distance, with the kit's `pan` meaning (used by the camera return). */
  glideBy(dx: number, dy: number): void;
  /** The Vehicle's screen position minus the framed position, or undefined when the camera is not known. */
  vehicleOffset(): Point | undefined;
  /** The Hero's copy of the camera, or undefined before it was read. */
  getCamera(): Camera | undefined;
  isFollowing(): boolean;
}

/** The camera is read from the view again after this many frames, in case the view moved it. */
export const RESYNC_FRAMES = 30;
const PROBE_COLUMNS = [0, 100, -100, 200, -200, 300, -300];
const MIN_MOVE_PX = 0.01;
const ZOOM_EPSILON = 1e-6;

export function createHeroCamera(deps: HeroCameraDeps): HeroCamera {
  const tilt = HERO_TILT_DEGREES;
  let cam: Camera | undefined;
  let following = true;
  let dirty = true;
  let needZoom = true;
  let verify = false;
  let sinceRead = 0;

  const centrePixel = (size: CanvasSize): Point => ({ x: size.width / 2, y: PLAYER_SCREEN_FRACTION * size.height });

  /** The camera of the view, rebuilt from two ground points on the camera-centre row. */
  function read(size: CanvasSize): Camera | undefined {
    const row = centrePixel(size).y;
    const found: Array<{ sx: number; p: Point }> = [];
    for (const offset of PROBE_COLUMNS) {
      const sx = size.width / 2 + offset;
      if (sx < 0 || sx > size.width) continue;
      const p = deps.groundAt({ x: sx, y: row });
      if (p === undefined) continue;
      found.push({ sx, p });
      if (found.length === 2) break;
    }
    const [a, b] = found;
    if (a === undefined || b === undefined) return undefined;
    // On the camera-centre row the ground scale is exactly the zoom.
    const zoom = (b.sx - a.sx) / (b.p.x - a.p.x);
    if (!(zoom > 0) || !Number.isFinite(zoom)) return undefined;
    const camera = createCamera({
      centerX: a.p.x - (a.sx - size.width / 2) / zoom,
      centerY: a.p.y,
      zoom,
      viewportWidth: size.width,
      viewportHeight: size.height,
    });
    return isViewError(camera) ? undefined : camera;
  }

  function moveCentre(size: CanvasSize, tx: number, ty: number): void {
    const anchor = centrePixel(size);
    for (let round = 0; round < 4 && cam !== undefined; round += 1) {
      const dx = tx - cam.centerX;
      const dy = ty - cam.centerY;
      if (Math.hypot(dx, dy) * cam.zoom < MIN_MOVE_PX) return;
      let share = 1;
      let moved = false;
      for (let attempt = 0; attempt < 6 && !moved; attempt += 1) {
        // Dragging the ground point that is `share * d` behind the centre onto the centre pixel.
        const behind = { x: cam.centerX - share * dx, y: cam.centerY - share * dy };
        const screen = projectTilted(behind, 0, tilt, cam);
        if (isViewError(screen) || deps.handle.pan === undefined) {
          share /= 2;
          continue;
        }
        const result = deps.handle.pan(screen.x - anchor.x, screen.y - anchor.y, anchor);
        if (isViewError(result)) {
          dirty = true;
          return;
        }
        cam = { ...cam, centerX: cam.centerX + share * dx, centerY: cam.centerY + share * dy };
        moved = true;
      }
      if (!moved) return;
    }
  }

  /** Moves the view to the wanted camera, after `clampCamera` has put it inside the map. */
  function settle(size: CanvasSize, wanted: Camera): void {
    let target = wanted;
    for (let round = 0; round < 3 && cam !== undefined; round += 1) {
      const clamped = deps.bounds === undefined ? target : clampCamera(target, size, deps.bounds);
      if (isViewError(clamped)) return; // The map is too small for the canvas: leave the camera.
      const ratio = clamped.zoom / cam.zoom;
      if (Math.abs(ratio - 1) > ZOOM_EPSILON && deps.handle.zoomAt !== undefined) {
        const result = deps.handle.zoomAt(centrePixel(size), ratio);
        if (isViewError(result)) return;
        // The view limits its own zoom: read what it did, and clamp again at that zoom.
        cam = read(size) ?? { ...cam, zoom: clamped.zoom };
        target = { ...clamped, zoom: cam.zoom };
        continue;
      }
      moveCentre(size, clamped.centerX, clamped.centerY);
      return;
    }
    // The zoom kept changing: move the centre at the zoom the view has.
    if (deps.bounds !== undefined) {
      const clamped = clampCamera(target, size, deps.bounds);
      if (!isViewError(clamped)) moveCentre(size, clamped.centerX, clamped.centerY);
    }
  }

  return {
    frame() {
      const size = deps.size();
      if (size === undefined) return;
      if (cam === undefined || dirty || sinceRead >= RESYNC_FRAMES) {
        const fresh = read(size);
        if (fresh !== undefined) {
          cam = fresh;
          dirty = false;
          sinceRead = 0;
        } else if (cam === undefined || dirty) {
          return;
        }
      }
      sinceRead += 1;
      if (cam === undefined) return;
      let wanted: Camera = cam;
      if (needZoom) {
        needZoom = false;
        verify = true;
        const zoom = deps.blockWidth === undefined ? undefined : zoomForBlocks(size.width, deps.blockWidth);
        if (zoom !== undefined) wanted = { ...cam, zoom };
      }
      if (following) {
        const framed = cameraFor(deps.vehicle(), wanted.zoom, size, HERO_ROW_FRACTION);
        if (!isViewError(framed)) wanted = framed;
      }
      settle(size, wanted);
      if (verify) {
        verify = false;
        dirty = true;
      }
    },
    visitorInput() {
      following = false;
      dirty = true;
    },
    followNow() {
      following = true;
      dirty = true;
    },
    resized() {
      cam = undefined;
      needZoom = true;
      dirty = true;
    },
    glideBy(dx, dy) {
      const size = deps.size();
      if (size === undefined || cam === undefined) return;
      const start = { x: size.width / 2, y: size.height / 2 };
      const held = unprojectTilted(start, tilt, cam);
      const now = unprojectTilted({ x: start.x + dx, y: start.y + dy }, tilt, cam);
      if (isViewError(held) || isViewError(now)) return;
      settle(size, { ...cam, centerX: cam.centerX + held.x - now.x, centerY: cam.centerY + held.y - now.y });
    },
    vehicleOffset() {
      const size = deps.size();
      if (size === undefined || cam === undefined) return undefined;
      const screen = projectTilted(deps.vehicle(), 0, tilt, cam);
      if (isViewError(screen)) return undefined;
      return { x: screen.x - size.width / 2, y: screen.y - HERO_ROW_FRACTION * size.height };
    },
    getCamera: () => (cam === undefined ? undefined : { ...cam }),
    isFollowing: () => following,
  };
}
