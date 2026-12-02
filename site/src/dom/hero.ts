import { Engine, isViewError, mountFullMap } from "@kit/index.js";
import type { FullMapHandle, FullMapMountOptions } from "@kit/index.js";
import cityMapText from "../../../apps/city-run/maps/city.map.json?raw";
import { loadCity } from "../../../apps/city-run/src/load-city.js";
import { HERO_VIEW_OPTIONS } from "../../../apps/city-run/src/views.js";
import { viewError } from "../../../apps/city-run/src/voice.js";
import { createVehicleSim } from "./vehicle-sim.js";

/** The City Run map text, the same file City Run loads (`apps/city-run/src/main.ts`). */
export const HERO_MAP_TEXT: string = cityMapText;

/** The part of an element that shows a message. */
export interface ErrorSlot {
  textContent: string | null;
  hidden: boolean;
}

export type MountFullMapFn = typeof mountFullMap;

export interface HeroDeps {
  /** The shared Hero_Engine. The Hero loads the City Run map into it. */
  engine: Engine;
  /** Live_Canvas of the Hero. */
  canvas: Parameters<MountFullMapFn>[0];
  /** Where a load or view error is shown. */
  errorSlot: ErrorSlot;
  liveRegion?: FullMapMountOptions["liveRegion"];
  services?: FullMapMountOptions["services"];
  /** The Guidance_Line, where the no-destination lines are shown. */
  guidanceLine?: ErrorSlot;
  /** Random source for the next place (tests only). */
  rng?: () => number;
  /** Replaces the kit mount function (tests pass a fake). */
  mount?: MountFullMapFn;
  /** Replaces the map text (tests only). Default: the City Run map. */
  mapText?: string;
}

export interface HeroHandle {
  /** Called on a Visibility_Gate loss. */
  destroy(): void;
  /** Mounts again on the same canvas, then follows the vehicle. */
  remount(): void;
  /** One simulation frame. The frame loop passes the time in. */
  frame(nowMs: number, dtMs: number): void;
}

function show(slot: ErrorSlot, text: string): void {
  slot.textContent = text;
  slot.hidden = false;
}

function clear(slot: ErrorSlot): void {
  slot.textContent = "";
  slot.hidden = true;
}

/**
 * Loads the City Run map into the Hero_Engine and mounts the kit's tilted
 * full map on the canvas with City Run's own view options. A load error is
 * shown with City Run's map-load line and nothing is drawn; a ViewError is
 * shown with City Run's view-error line. Neither stops the rest of the page.
 */
export function mountHero(deps: HeroDeps): HeroHandle {
  const mount = deps.mount ?? mountFullMap;
  let handle: FullMapHandle | undefined;

  const loaded = loadCity(deps.engine, deps.mapText ?? HERO_MAP_TEXT);
  if (!loaded.ok) {
    show(deps.errorSlot, loaded.message);
    return { destroy() {}, remount() {}, frame() {} };
  }

  const sim = createVehicleSim({
    engine: deps.engine,
    rng: deps.rng,
    showLine: (text) => {
      if (deps.guidanceLine) show(deps.guidanceLine, text);
    },
  });

  function mountView(): void {
    const result = mount(deps.canvas, deps.engine, {
      tilted: true,
      tiltAngleDegrees: HERO_VIEW_OPTIONS.tiltAngleDegrees,
      blockDetail: { ...HERO_VIEW_OPTIONS.blockDetail },
      playerMarker: HERO_VIEW_OPTIONS.playerMarker,
      liveRegion: deps.liveRegion,
      services: deps.services,
    });
    if (isViewError(result)) {
      show(deps.errorSlot, viewError(result.message));
      return;
    }
    clear(deps.errorSlot);
    handle = result;
    handle.follow();
  }

  mountView();

  return {
    destroy() {
      handle?.destroy();
      handle = undefined;
    },
    remount() {
      if (handle !== undefined) return;
      mountView();
    },
    frame(nowMs, dtMs) {
      sim.frame(nowMs, dtMs);
    },
  };
}
