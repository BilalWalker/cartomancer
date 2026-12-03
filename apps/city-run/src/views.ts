// View mounting: owns the handles of the three kit views.
//
// The tilted view (main canvas) and the minimap (mini canvas) are mounted
// once and kept for the life of the page. The full map is mounted when the
// overlay opens and destroyed when it closes. Every view draws the player
// as a vehicle. A kit `ViewError` goes to the HUD and never stops the
// other mounts.
//
// The kit needs a canvas with a nonzero CSS size when it mounts. The page
// must show the overlay BEFORE it calls `openFullMap`, or the mount is
// refused with a ViewError.
import {
  blockHeightValue,
  isViewError,
  mountFullMap,
  mountMinimap,
  mountTiltedView,
} from "@kit/index.js";
import type { Engine, FullMapHandle, FullMapSelection, ImageLookup } from "@kit/index.js";

import { openingZoomFactor } from "./open-zoom.js";
import type { OpenZoomExtent } from "./open-zoom.js";
import { viewError, viewNotice } from "./voice.js";

/** The tallest block of the map as the full map draws it (no height factors), in world units. */
function tallestBlock(map: NonNullable<ReturnType<Engine["getMap"]>>): number {
  let tallest = 0;
  for (const prop of map.props) {
    const h = blockHeightValue(prop);
    if (Number.isFinite(h) && h > tallest) tallest = h;
  }
  return tallest;
}

/** The box that holds every node, place, prop and blocked-area corner of the map. */
function extentOfMap(map: NonNullable<ReturnType<Engine["getMap"]>>): OpenZoomExtent {
  const box = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
  const add = (x: number, y: number, reach = 0): void => {
    box.minX = Math.min(box.minX, x - reach);
    box.maxX = Math.max(box.maxX, x + reach);
    box.minY = Math.min(box.minY, y - reach);
    box.maxY = Math.max(box.maxY, y + reach);
  };
  let halfRoad = 0;
  for (const road of map.roads) if (Number.isFinite(road.width)) halfRoad = Math.max(halfRoad, road.width / 2);
  for (const node of map.nodes) add(node.x, node.y, halfRoad);
  for (const place of map.places) add(place.x, place.y);
  for (const prop of map.props) add(prop.x, prop.y, Math.hypot(prop.width, prop.height) / 2);
  for (const area of map.blockedAreas) for (const point of area.polygon) add(point.x, point.y);
  return box;
}

/** Tilt of the driving view. The kit allows 20 to 70 degrees. */
export const TILT_ANGLE_DEGREES = 50;

/**
 * Block detail for the main view and the full map overlay: window rows, a
 * roof rim and ground shadows. The minimap stays flat (see the decision
 * in .work/minimap-decision.md), so it gets neither `tilted` nor detail.
 */
/** Following the player from straight above, the map is this many times nearer than fitted to the whole city. */
export const FLAT_FOLLOW_ZOOM = 3;

export const BLOCK_DETAIL = { windows: true, roofRim: true, shadow: true, shading: true, facades: true } as const;

/**
 * What draws the buildings of the driving view. The graphics card draws
 * plain lit faces, so a look with windows or roof rims (the first town)
 * stays with 2D; the plan maps, whose buildings are plain, go to the card.
 * Where the card cannot be used the kit draws in 2D by itself.
 */
export function rendererFor(detail: { windows?: boolean; roofRim?: boolean }): "canvas" | "webgl" {
  return detail.windows === true || detail.roofRim === true ? "canvas" : "webgl";
}

/**
 * The ground picture is large and a tilted view that follows the player
 * redraws it every frame, so every view of this map draws it unsmoothed.
 */
export const SMOOTH_PICTURES = false;

/** Tilt of a view that shows the town from further up, as the landing page's hero does. */
export const HERO_TILT_ANGLE_DEGREES = 60;

/** Which details the tilted views draw on buildings. A map with many buildings may leave some off. */
export interface BlockDetail {
  windows?: boolean;
  roofRim?: boolean;
  shadow?: boolean;
  /** The thin line around walls and roofs; on unless false. */
  outline?: boolean;
  /** Roads drawn as exact shapes with smooth edges instead of stepped strokes; off unless true. */
  roadShapes?: boolean;
}

export const HERO_VIEW_OPTIONS = {
  tiltAngleDegrees: HERO_TILT_ANGLE_DEGREES,
  blockDetail: BLOCK_DETAIL,
  playerMarker: "vehicle",
  smoothPictures: SMOOTH_PICTURES,
} as const;

/** The tilt range of the full map a player may choose, inside the kit's 20 to 70 degrees. */
export const FULL_MAP_TILT_MIN = 25;
export const FULL_MAP_TILT_MAX = 68;

/** The kit mount functions, injected so tests can use fakes. */
export interface Mounts {
  mountTiltedView: typeof mountTiltedView;
  mountMinimap: typeof mountMinimap;
  mountFullMap: typeof mountFullMap;
}

/** The real kit mount functions. */
export const realMounts: Mounts = { mountTiltedView, mountMinimap, mountFullMap };

/** Where messages go. */
export interface ViewsHud {
  showNotice(text: string): void;
  showError(text: string): void;
  /** Takes the error away when it is still `text`. */
  clearError?(text: string): void;
}

export interface ViewsOptions extends Partial<Mounts> {
  engine: Engine;
  hud: ViewsHud;
  canvases: { main: HTMLCanvasElement; mini: HTMLCanvasElement };
  onSelect: (selection: FullMapSelection) => void;
  liveRegion: HTMLElement;
  /** The loaded pictures the map refers to (the ground picture), given to every view. */
  images?: ImageLookup;
  /** The building detail of this map's look. Default: BLOCK_DETAIL (windows, roof rim, shadow). */
  blockDetail?: BlockDetail;
}

interface Handle {
  resize(): unknown;
  destroy(): void;
}

function messageOf(result: unknown): string | undefined {
  if (isViewError(result)) return result.message;
  if (typeof result === "object" && result !== null && "message" in result) {
    return String((result as { message: unknown }).message);
  }
  return undefined;
}

export class Views {
  private readonly mounts: Mounts;
  private readonly options: ViewsOptions;
  private tilted: Handle | undefined;
  private minimap: Handle | undefined;
  private fullMap: FullMapHandle | undefined;
  private fullMapCanvas: HTMLCanvasElement | undefined;
  /** What the open full map shows; set by followPlayer and showWholeCity. */
  private fullMapMode: "follow" | "whole" = "follow";
  /** True: the full map is drawn from straight above, with the shadows of the buildings. */
  private fullMapFlat = false;
  private staticDone = false;

  constructor(options: ViewsOptions) {
    this.options = options;
    this.mounts = {
      mountTiltedView: options.mountTiltedView ?? realMounts.mountTiltedView,
      mountMinimap: options.mountMinimap ?? realMounts.mountMinimap,
      mountFullMap: options.mountFullMap ?? realMounts.mountFullMap,
    };
  }

  private readonly onNotice = (notice: { message: string }): void => {
    this.options.hud.showNotice(viewNotice(notice.message));
  };

  /** The picture options: unsmoothed drawing, and `images` only when the page gave pictures. */
  private imageOption(): { images?: ImageLookup; smoothPictures: boolean } {
    return this.options.images === undefined
      ? { smoothPictures: SMOOTH_PICTURES }
      : { images: this.options.images, smoothPictures: SMOOTH_PICTURES };
  }

  /** Mounts the tilted view and the minimap, once. */
  mountStatic(): void {
    if (this.staticDone) return;
    this.staticDone = true;
    const { engine, canvases, hud } = this.options;

    const tilted = this.mounts.mountTiltedView(canvases.main, engine, {
      tiltAngleDegrees: TILT_ANGLE_DEGREES,
      heightFactors: { building: 1.2 },
      blockDetail: { ...(this.options.blockDetail ?? BLOCK_DETAIL) },
      playerMarker: "vehicle",
      renderer: rendererFor(this.options.blockDetail ?? BLOCK_DETAIL),
      onNotice: this.onNotice,
      ...this.imageOption(),
    });
    const tiltedMessage = messageOf(tilted);
    if (tiltedMessage !== undefined) hud.showError(viewError(tiltedMessage));
    else this.tilted = tilted as Handle;

    const minimap = this.mounts.mountMinimap(canvases.mini, engine, {
      zoom: 1.5,
      playerMarker: "vehicle",
      onNotice: this.onNotice,
      ...this.imageOption(),
    });
    const miniMessage = messageOf(minimap);
    if (miniMessage !== undefined) hud.showError(viewError(miniMessage));
    else this.minimap = minimap as Handle;
  }

  /**
   * Mounts the full map on the overlay canvas. The overlay must already be
   * visible so the canvas has a nonzero CSS size. Returns true when the map
   * is open.
   */
  openFullMap(canvas: HTMLCanvasElement): boolean {
    if (this.fullMap !== undefined) return true;
    const { engine, hud, onSelect, liveRegion } = this.options;
    const result = this.mounts.mountFullMap(canvas, engine, {
      onSelect,
      // A marker can be put anywhere: a spot off the roads goes to the nearest road.
      selectAnywhere: true,
      // From straight above the buildings are flat shapes, and their shadows tell their heights.
      tilted: !this.fullMapFlat,
      flatShadows: this.fullMapFlat,
      // Tilted, the buildings of a plain look go to the graphics card, as in the driving view.
      renderer: this.fullMapFlat ? "canvas" : rendererFor(this.options.blockDetail ?? BLOCK_DETAIL),
      tiltAngleDegrees: TILT_ANGLE_DEGREES,
      blockDetail: { ...(this.options.blockDetail ?? BLOCK_DETAIL) },
      playerMarker: "vehicle",
      onNotice: this.onNotice,
      liveRegion,
      services: { createResizeObserver: this.createResizeObserver },
      ...this.imageOption(),
    });
    const message = messageOf(result);
    if (message !== undefined) {
      hud.showError(viewError(message));
      return false;
    }
    this.fullMap = result as FullMapHandle;
    this.fullMapCanvas = canvas;
    this.followPlayer();
    return true;
  }

  /**
   * Zooms the open full map in so the city covers the canvas, then follows the
   * player. A ViewError from either call is shown as a note and the map stays
   * on the kit's fit.
   */
  followPlayer(): void {
    const handle = this.fullMap;
    const canvas = this.fullMapCanvas;
    if (handle === undefined || canvas === undefined) return;
    this.fullMapMode = "follow";
    const { engine, hud } = this.options;
    const map = engine.getMap();
    const position = engine.getPosition();
    if (map === undefined || position === undefined) return;
    const rect = canvas.getBoundingClientRect();
    const factor = this.fullMapFlat
      ? FLAT_FOLLOW_ZOOM
      : openingZoomFactor({
      viewportWidth: rect.width,
      viewportHeight: rect.height,
      extent: extentOfMap(map),
      centre: { x: position.x, y: position.y },
      tiltAngleDegrees: TILT_ANGLE_DEGREES,
          liftWorldUnits: tallestBlock(map),
        });
    // From the fit, so the factor applies to the zoom it was worked out for, however often this runs.
    const fitted = handle.fit();
    if (fitted !== undefined) {
      hud.showNotice(viewNotice(fitted.message));
      return;
    }
    const zoomed = handle.zoomAt({ x: rect.width / 2, y: rect.height / 2 }, factor);
    if (zoomed !== undefined) {
      hud.showNotice(viewNotice(zoomed.message));
      return;
    }
    const followed = handle.follow();
    if (followed !== undefined) hud.showNotice(viewNotice(followed.message));
  }

  /** Turns the open full map about the middle of its view. Does nothing while it is closed. */
  turnFullMap(degrees: number): void {
    const handle = this.fullMap;
    if (handle === undefined || typeof handle.rotateBy !== "function") return;
    const failed = handle.rotateBy(degrees);
    if (failed !== undefined) this.options.hud.showNotice(viewNotice(failed.message));
  }

  /**
   * Tilts the open full map by `degrees` (more is flatter to the ground),
   * kept inside the kit's 20 to 70 degrees. Does nothing while it is closed.
   */
  tiltFullMap(degrees: number): void {
    if (this.fullMapFlat) return;
    const handle = this.fullMap;
    if (handle === undefined || typeof handle.getView !== "function" || typeof handle.setTiltAngle !== "function") return;
    const view = handle.getView();
    if ("message" in view || view.tiltAngleDegrees === undefined) return;
    const wanted = Math.min(FULL_MAP_TILT_MAX, Math.max(FULL_MAP_TILT_MIN, view.tiltAngleDegrees + degrees));
    if (wanted === view.tiltAngleDegrees) return;
    const failed = handle.setTiltAngle(wanted);
    if (failed !== undefined) this.options.hud.showNotice(viewNotice(failed.message));
  }

  /**
   * Changes the full map between tilted and from straight above, and
   * returns true when it is now from above. An open map is mounted again
   * the other way and keeps showing the whole city or following the player.
   */
  toggleFullMapFlat(): boolean {
    this.fullMapFlat = !this.fullMapFlat;
    const canvas = this.fullMapCanvas;
    if (this.fullMap !== undefined && canvas !== undefined) {
      const mode = this.fullMapMode;
      this.closeFullMap();
      if (this.openFullMap(canvas as HTMLCanvasElement) && mode === "whole") this.showWholeCity();
    }
    return this.fullMapFlat;
  }

  /** True while the full map is drawn from straight above. */
  isFullMapFlat(): boolean {
    return this.fullMapFlat;
  }

  /** The kit fits a tilted map again on every resize; in follow mode the opening zoom is put back. */
  private afterFullMapResize(): void {
    if (this.fullMap !== undefined && this.fullMapMode === "follow") this.followPlayer();
  }

  /** The kit's resize observer, with the opening zoom put back after each of its callbacks. */
  private readonly createResizeObserver = (
    callback: () => void,
  ): { observe(element: unknown): void; disconnect(): void } => {
    const Observer = (globalThis as { ResizeObserver?: typeof ResizeObserver }).ResizeObserver;
    if (typeof Observer !== "function") return { observe(): void {}, disconnect(): void {} };
    const observer = new Observer(() => {
      callback();
      this.afterFullMapResize();
    });
    return {
      observe: (element) => observer.observe(element as Element),
      disconnect: () => observer.disconnect(),
    };
  };

  /** Fits the whole city in the open full map and stops following the player. */
  showWholeCity(): void {
    const handle = this.fullMap;
    if (handle === undefined) return;
    this.fullMapMode = "whole";
    // A pan of nothing ends following, which would otherwise pull the fit back onto the player.
    const stopped = handle.pan(0, 0);
    if (stopped !== undefined) {
      this.options.hud.showNotice(viewNotice(stopped.message));
      return;
    }
    const fitted = handle.fit();
    if (fitted !== undefined) this.options.hud.showNotice(viewNotice(fitted.message));
  }

  closeFullMap(): void {
    const handle = this.fullMap;
    if (handle === undefined) return;
    this.fullMap = undefined;
    this.fullMapCanvas = undefined;
    handle.destroy();
  }

  isFullMapOpen(): boolean {
    return this.fullMap !== undefined;
  }

  /** The error the last failed resize put on the HUD, until a resize goes well. */
  private resizeError: string | undefined;

  /**
   * Tells every mounted view to read its canvas size again. An error from
   * a size too small to draw in stays only until every view takes its size.
   */
  resizeAll(): void {
    let failed: string | undefined;
    for (const handle of [this.tilted, this.minimap, this.fullMap]) {
      if (handle === undefined) continue;
      const message = messageOf(handle.resize());
      if (message !== undefined) failed = viewError(message);
    }
    if (failed !== undefined) {
      this.options.hud.showError(failed);
      this.resizeError = failed;
    } else if (this.resizeError !== undefined) {
      // The window is usable again: the error of the too-small window goes.
      this.options.hud.clearError?.(this.resizeError);
      this.resizeError = undefined;
    }
    this.afterFullMapResize();
  }

  destroyAll(): void {
    this.closeFullMap();
    const tilted = this.tilted;
    const minimap = this.minimap;
    this.tilted = undefined;
    this.minimap = undefined;
    tilted?.destroy();
    minimap?.destroy();
    this.staticDone = false;
  }
}
