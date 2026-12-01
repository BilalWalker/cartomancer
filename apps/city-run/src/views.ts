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
  isViewError,
  mountFullMap,
  mountMinimap,
  mountTiltedView,
} from "@kit/index.js";
import type { Engine, FullMapHandle, FullMapSelection } from "@kit/index.js";

import { viewError, viewNotice } from "./voice.js";

/** Tilt of the driving view. The kit allows 20 to 70 degrees. */
export const TILT_ANGLE_DEGREES = 50;

/**
 * Block detail for the main view and the full map overlay: window rows, a
 * roof rim and ground shadows. The minimap stays flat (see the decision
 * in .work/minimap-decision.md), so it gets neither `tilted` nor detail.
 */
export const BLOCK_DETAIL = { windows: true, roofRim: true, shadow: true } as const;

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
}

export interface ViewsOptions extends Partial<Mounts> {
  engine: Engine;
  hud: ViewsHud;
  canvases: { main: HTMLCanvasElement; mini: HTMLCanvasElement };
  onSelect: (selection: FullMapSelection) => void;
  liveRegion: HTMLElement;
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
  private fullMap: Handle | undefined;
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

  /** Mounts the tilted view and the minimap, once. */
  mountStatic(): void {
    if (this.staticDone) return;
    this.staticDone = true;
    const { engine, canvases, hud } = this.options;

    const tilted = this.mounts.mountTiltedView(canvases.main, engine, {
      tiltAngleDegrees: TILT_ANGLE_DEGREES,
      heightFactors: { building: 1.2 },
      blockDetail: { ...BLOCK_DETAIL },
      playerMarker: "vehicle",
      onNotice: this.onNotice,
    });
    const tiltedMessage = messageOf(tilted);
    if (tiltedMessage !== undefined) hud.showError(viewError(tiltedMessage));
    else this.tilted = tilted as Handle;

    const minimap = this.mounts.mountMinimap(canvases.mini, engine, {
      zoom: 1.5,
      playerMarker: "vehicle",
      onNotice: this.onNotice,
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
      tilted: true,
      tiltAngleDegrees: TILT_ANGLE_DEGREES,
      blockDetail: { ...BLOCK_DETAIL },
      playerMarker: "vehicle",
      onNotice: this.onNotice,
      liveRegion,
    });
    const message = messageOf(result);
    if (message !== undefined) {
      hud.showError(viewError(message));
      return false;
    }
    this.fullMap = result as FullMapHandle;
    return true;
  }

  closeFullMap(): void {
    const handle = this.fullMap;
    if (handle === undefined) return;
    this.fullMap = undefined;
    handle.destroy();
  }

  isFullMapOpen(): boolean {
    return this.fullMap !== undefined;
  }

  /** Tells every mounted view to read its canvas size again. */
  resizeAll(): void {
    for (const handle of [this.tilted, this.minimap, this.fullMap]) {
      if (handle === undefined) continue;
      const message = messageOf(handle.resize());
      if (message !== undefined) this.options.hud.showError(viewError(message));
    }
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
