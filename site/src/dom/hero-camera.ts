// The Hero's camera. The kit's full-map handle has no camera read-back and its `follow()`
// centres the Vehicle, so the Hero keeps its own copy of the camera, moves the kit's camera
// with `pan` and `zoomAt` only, and never calls `follow()` (a `pan` also ends the kit's own
// follow mode). The camera is not limited to the map: the kit draws its ground colour past the edge.
// The copy is read again from the view (two ground probes on the camera-centre row) after the
// visitor's input, after a resize, once after mounting and every RESYNC_FRAMES frames.
// This module reads no clock.
import { createCamera, isViewError, PLAYER_SCREEN_FRACTION, projectTilted, unprojectTilted } from "@kit/index.js";
import type { Camera, Point } from "@kit/index.js";
import {
  HERO_ROW_FRACTION,
  HERO_TILT_DEGREES,
  cameraFor,
  zoomForBlocks,
  HERO_ROW_MAX,
  HERO_ROW_MIN,
  FOLLOW_BLOCKS_MAX,
  FOLLOW_BLOCKS_MIN,
} from "../core/hero-framing.js";
import type { CanvasSize } from "../core/hero-framing.js";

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
  /** The Block_Width in world units; without it the zoom is left as the view has it. */
  blockWidth: number | undefined;
  /**
   * Called once, after a read-back of the view shows the zoom in the Follow_Range and the Vehicle
   * on the Vehicle_Row (the Framed_Gate opens). Not called again until a new camera is made.
   */
  onFramed?(): void;
  /** Called when a resize makes the drawn view unframed again; `onFramed` follows once it is framed. */
  onUnframed?(): void;
  /**
   * The camera the kit's view starts with (the fit of the map into the canvas), computed without
   * reading the view. Used only when the view cannot be read yet, so the first move can be made.
   */
  fitCamera?(size: CanvasSize): Camera | undefined;
}

export interface HeroCamera {
  /** Once per frame: reads the view when needed, frames the Vehicle. */
  frame(): void;
  /** The visitor moved or zoomed the camera: stop framing, read the camera again. */
  visitorInput(): void;
  /** Frame the Vehicle again from the next frame. */
  followNow(): void;
  /** The canvas changed size: the view fitted itself again, so zoom and frame again. */
  resized(): void;
  /** A pan by a screen distance, with the kit's `pan` meaning (used by the camera return). */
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
/** Other rows and columns, as shares of the canvas, tried when the centre row finds no ground. */
const EXTRA_ROW_SHARES = [0.6, 0.9, 0.5, 0.4, 0.3];
const EXTRA_COLUMN_SHARES = [0.5, 0.2, 0.8, 0.35, 0.65, 0.1, 0.9];
const MIN_PROBE_SPACING_PX = 50;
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
  let framedSent = false;
  /** True while `cam` comes from the fall-back and the view has not been read: not shown to others. */
  let provisional = false;

  const centrePixel = (size: CanvasSize): Point => ({ x: size.width / 2, y: PLAYER_SCREEN_FRACTION * size.height });

  /**
   * The camera of the view, rebuilt from two ground points. The camera-centre row is tried first;
   * the kit's selection refuses ground more than 100 units from a road, so when the centre row
   * lies off the roads (the whole-city view on a narrow phone canvas) other rows are tried.
   * Under the tilted projection a ground point is `centre + unit(screen) / zoom`, where `unit`
   * is the projection at zoom 1 around the origin, so any two ground points give zoom and centre.
   */
  function read(size: CanvasSize): Camera | undefined {
    const unitCamera = createCamera({
      centerX: 0,
      centerY: 0,
      zoom: 1,
      viewportWidth: size.width,
      viewportHeight: size.height,
    });
    if (isViewError(unitCamera)) return undefined;
    const candidates: Point[] = [];
    const centreRow = centrePixel(size).y;
    for (const offset of PROBE_COLUMNS) {
      const sx = size.width / 2 + offset;
      if (sx >= 0 && sx <= size.width) candidates.push({ x: sx, y: centreRow });
    }
    for (const rowShare of EXTRA_ROW_SHARES) {
      for (const columnShare of EXTRA_COLUMN_SHARES) {
        candidates.push({ x: columnShare * size.width, y: rowShare * size.height });
      }
    }
    let first: { s: Point; p: Point; u: Point } | undefined;
    for (const s of candidates) {
      if (first !== undefined && Math.hypot(s.x - first.s.x, s.y - first.s.y) < MIN_PROBE_SPACING_PX) continue;
      const p = deps.groundAt(s);
      if (p === undefined) continue;
      const u = unprojectTilted(s, tilt, unitCamera);
      if (isViewError(u)) continue;
      if (first === undefined) {
        first = { s, p, u };
        continue;
      }
      const dux = u.x - first.u.x;
      const duy = u.y - first.u.y;
      // Use the axis along which the two points are farther apart.
      const zoom = Math.abs(dux) >= Math.abs(duy) ? dux / (p.x - first.p.x) : duy / (p.y - first.p.y);
      if (!(zoom > 0) || !Number.isFinite(zoom)) continue;
      const camera = createCamera({
        centerX: first.p.x - first.u.x / zoom,
        centerY: first.p.y - first.u.y / zoom,
        zoom,
        viewportWidth: size.width,
        viewportHeight: size.height,
      });
      return isViewError(camera) ? undefined : camera;
    }
    return undefined;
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

  /** Moves the view to the wanted camera: first the zoom, then the centre. */
  function settle(size: CanvasSize, wanted: Camera): void {
    let target = wanted;
    for (let round = 0; round < 3 && cam !== undefined; round += 1) {
      const ratio = target.zoom / cam.zoom;
      if (Math.abs(ratio - 1) > ZOOM_EPSILON && deps.handle.zoomAt !== undefined) {
        const result = deps.handle.zoomAt(centrePixel(size), ratio);
        if (isViewError(result)) return;
        // The view limits its own zoom: read what it did, and aim again at that zoom.
        const readBack = read(size);
        if (readBack !== undefined) provisional = false;
        cam = readBack ?? { ...cam, zoom: target.zoom };
        target = { ...target, zoom: cam.zoom };
        continue;
      }
      moveCentre(size, target.centerX, target.centerY);
      return;
    }
    // The zoom kept changing: move the centre at the zoom the view has.
    moveCentre(size, target.centerX, target.centerY);
  }

  /** Opens the Framed_Gate once, when a read-back shows the Follow_Range and the Vehicle_Row. */
  function checkFramed(size: CanvasSize, camera: Camera): void {
    if (framedSent || deps.onFramed === undefined) return;
    if (deps.blockWidth !== undefined) {
      const blocks = size.width / (camera.zoom * deps.blockWidth);
      if (!(blocks >= FOLLOW_BLOCKS_MIN && blocks <= FOLLOW_BLOCKS_MAX)) return;
    }
    const screen = projectTilted(deps.vehicle(), 0, tilt, camera);
    if (isViewError(screen)) return;
    const row = screen.y / size.height;
    if (!(row >= HERO_ROW_MIN && row <= HERO_ROW_MAX)) return;
    framedSent = true;
    deps.onFramed();
  }

  return {
    frame() {
      const size = deps.size();
      if (size === undefined) return;
      if (cam === undefined || dirty || sinceRead >= RESYNC_FRAMES) {
        const fresh = read(size);
        if (fresh !== undefined) {
          cam = fresh;
          provisional = false;
          dirty = false;
          sinceRead = 0;
          checkFramed(size, fresh);
        } else if (cam === undefined) {
          // The view cannot be read yet: start from the camera it opens with, then read it back.
          const opening = deps.fitCamera?.(size);
          if (opening === undefined) return;
          cam = opening;
          provisional = true;
          sinceRead = 0;
        } else if (dirty) {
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
      // Until the Framed_Gate has opened, every move is read back on the next frame.
      if (!framedSent && deps.onFramed !== undefined) dirty = true;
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
      provisional = false;
      needZoom = true;
      dirty = true;
      // The kit fits the whole map again on a resize, so what is drawn until the next read-back
      // is not framed: close the gate until it is.
      if (framedSent) {
        framedSent = false;
        deps.onUnframed?.();
      }
    },
    glideBy(dx, dy) {
      const size = deps.size();
      if (size === undefined || cam === undefined || provisional) return;
      const start = { x: size.width / 2, y: size.height / 2 };
      const held = unprojectTilted(start, tilt, cam);
      const now = unprojectTilted({ x: start.x + dx, y: start.y + dy }, tilt, cam);
      if (isViewError(held) || isViewError(now)) return;
      settle(size, { ...cam, centerX: cam.centerX + held.x - now.x, centerY: cam.centerY + held.y - now.y });
    },
    vehicleOffset() {
      const size = deps.size();
      if (size === undefined || cam === undefined || provisional) return undefined;
      const screen = projectTilted(deps.vehicle(), 0, tilt, cam);
      if (isViewError(screen)) return undefined;
      return { x: screen.x - size.width / 2, y: screen.y - HERO_ROW_FRACTION * size.height };
    },
    getCamera: () => (cam === undefined || provisional ? undefined : { ...cam }),
    isFollowing: () => following,
  };
}
