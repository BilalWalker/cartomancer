import { Engine, isViewError, mountFullMap } from "@kit/index.js";
import type { Camera, Destination, FullMapHandle, FullMapMountOptions } from "@kit/index.js";
import cityMapText from "../../../apps/city-run/maps/city.map.json?raw";
import { loadCity } from "../../../apps/city-run/src/load-city.js";
import { HERO_VIEW_OPTIONS } from "../../../apps/city-run/src/views.js";
import { viewError } from "../../../apps/city-run/src/voice.js";
import { announceThrottled, flushAnnouncement } from "../core/announce-throttle.js";
import type { TextTarget } from "../core/announce-throttle.js";
import { createGuidanceController } from "../core/guidance-hold.js";
import { blockWidthWorld, fitCameraFor } from "../core/hero-framing.js";
import { createHeroInteraction } from "./hero-interaction.js";
import type { HeroInteraction, InteractionZoom } from "./hero-interaction.js";
import { createVehicleSim } from "./vehicle-sim.js";
import type { ReloadResult } from "./vehicle-sim.js";

/** The City Run map text, the same file City Run loads (`apps/city-run/src/main.ts`). */
export const HERO_MAP_TEXT: string = cityMapText;

/** The part of an element that shows a message. */
export interface ErrorSlot {
  textContent: string | null;
  hidden: boolean;
}

export type MountFullMapFn = typeof mountFullMap;

/** The attribute of the Framed_Gate on the Hero canvas. */
export const FRAMED_ATTRIBUTE = "data-framed";

export interface HeroDeps {
  /** The shared Hero_Engine. The Hero loads the City Run map into it. */
  engine: Engine;
  /** Live_Canvas of the Hero. */
  canvas: Parameters<MountFullMapFn>[0];
  /** Where a load or view error is shown. */
  errorSlot: ErrorSlot;
  /**
   * The Hero's polite live region. Guidance lines and the place names announced on keyboard
   * focus are written here through the 2-second throttle.
   */
  announceRegion?: TextTarget;
  services?: FullMapMountOptions["services"];
  /** The Guidance_Line, where the no-destination lines are shown. */
  guidanceLine?: ErrorSlot;
  /** The Click_Hint. It is hidden the first time the visitor sets a destination on the map (Requirement 3.19). */
  clickHint?: { hidden: boolean };
  /** Random source for the next place (tests only). */
  rng?: () => number;
  /** Replaces the kit mount function (tests pass a fake). */
  mount?: MountFullMapFn;
  /** Replaces the map text (tests only). Default: the City Run map. */
  mapText?: string;
  /**
   * The visitor's `prefers-reduced-motion: reduce` setting, read once by main.ts. When true the
   * Hero shows one still frame (the vehicle on the depot, no destination yet) and nothing moves
   * until `play()` is called.
   */
  reducedMotion?: boolean;
  /** The wheel, touch and zoom-button controls, bound again after every mount (main.ts makes them). */
  zoom?: InteractionZoom;
  /** The loaded pictures the City Run map refers to (its ground picture). */
  images?: FullMapMountOptions["images"];
}

export interface HeroHandle {
  /** Called on a Visibility_Gate loss. */
  destroy(): void;
  /** Mounts again on the same canvas, then follows the vehicle. */
  remount(): void;
  /** One simulation frame. The frame loop passes the time in. Does nothing while the view is destroyed. */
  frame(nowMs: number, dtMs: number): void;
  /**
   * One simulation frame that runs whether or not the Hero's own view is mounted. main.ts calls
   * it instead of `frame` while the Hero is off screen but the One map three views Section is
   * visible, so the shared vehicle keeps moving for those views. The Hero's view stays destroyed.
   */
  simulate(nowMs: number, dtMs: number): void;
  /**
   * Reads the canvas size again and resizes the view. The vehicle, the destination and the
   * route are not touched. Does nothing while the view is destroyed.
   */
  resize(): void;
  /** True while the Hero is still, waiting for `play()`. Always false without reduced motion. */
  isStill(): boolean;
  /** Starts the Autopilot (first destination set now) and the framing. Safe to call twice. */
  play(): void;
  /** The Hero's copy of the camera, for the `?test` probe and tests, or undefined before it is read. */
  getCamera(): Camera | undefined;
  /** True while the camera frames the Vehicle every frame; false after the visitor moved the camera. */
  isFollowing(): boolean;
  /**
   * Loads other map text into the shared engine at once (no frame needed), then feeds the
   * Vehicle position and sets the earlier destination again, because `loadMap` clears both.
   * The driving world follows the new map, and the camera keeps framing the Vehicle.
   */
  reloadMap(text: string): ReloadResult;
  /**
   * Records a destination that was set on the engine from outside (the `?test` probe), so the
   * vehicle drives to it and a later `reloadMap` keeps it, as for a destination the visitor chose.
   */
  adoptDestination(destination: Destination): void;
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
    return {
      destroy() {},
      remount() {},
      frame() {},
      simulate() {},
      resize() {},
      isStill: () => false,
      play() {},
      getCamera: () => undefined,
      isFollowing: () => false,
      reloadMap: () => ({ ok: false, message: loaded.message }),
      adoptDestination() {},
    };
  }

  const map = deps.engine.getMap();
  let lastNowMs = 0;
  /** True between destroy() and remount(): no simulation step runs while hidden. */
  let paused = false;
  let interaction: HeroInteraction | undefined;
  const announce = (text: string, nowMs: number): void => {
    if (deps.announceRegion) announceThrottled(deps.announceRegion, text, nowMs);
  };
  const line = createGuidanceController({
    write: (text) => {
      if (deps.guidanceLine) show(deps.guidanceLine, text);
    },
    announce,
  });
  const sim = createVehicleSim({
    engine: deps.engine,
    rng: deps.rng,
    showLine: (text) => line.showPlain(text, lastNowMs),
    onDestinationSet: () => interaction?.destinationSetBySim(),
    idle: deps.reducedMotion === true,
  });
  const heroInteraction = createHeroInteraction({
    engine: deps.engine,
    sim,
    line,
    announce,
    framing: {
      blockWidth: map ? blockWidthWorld(map) : undefined,
      fitCamera: (size) => (map ? fitCameraFor(map, size) : undefined),
    },
    onFramed: () => setFramed(true),
    onUnframed: () => setFramed(false),
    zoom: deps.zoom,
    onVisitorDestination: () => {
      if (deps.clickHint) deps.clickHint.hidden = true;
    },
  });
  interaction = heroInteraction;

  /** The Framed_Gate: CSS keeps the canvas hidden while this is "false" (Requirement 1.14). */
  function setFramed(framed: boolean): void {
    (deps.canvas as { setAttribute?: (name: string, value: string) => void }).setAttribute?.(
      FRAMED_ATTRIBUTE,
      String(framed),
    );
  }

  function mountView(): void {
    setFramed(false);
    // The kit draws only when the engine has a position, and it may draw on the very next
    // animation frame: the Vehicle is in the engine before the view is mounted.
    const car = sim.getVehicle();
    deps.engine.feedPosition({ x: car.x, y: car.y, headingDegrees: car.headingDegrees }, lastNowMs);
    const result = mount(deps.canvas, deps.engine, {
      tilted: true,
      tiltAngleDegrees: HERO_VIEW_OPTIONS.tiltAngleDegrees,
      blockDetail: { ...HERO_VIEW_OPTIONS.blockDetail },
      playerMarker: HERO_VIEW_OPTIONS.playerMarker,
      smoothPictures: HERO_VIEW_OPTIONS.smoothPictures,
      // The hero must keep every frame short; turned text costs too much there.
      roadLabels: false,
      // The buildings on the graphics card: in 2D they took about 15 ms of a frame on a laptop
      // chip. Where WebGL cannot be had the kit draws them in 2D by itself.
      renderer: "webgl",
      onSelect: (selection) => heroInteraction.onSelect(selection),
      onGuidance: (sentence) => heroInteraction.onGuidance(sentence),
      liveRegion: heroInteraction.liveRegion,
      services: deps.services,
      ...(deps.images === undefined ? {} : { images: deps.images }),
    });
    if (isViewError(result)) {
      show(deps.errorSlot, viewError(result.message));
      return;
    }
    clear(deps.errorSlot);
    handle = result;
    // No `follow()`: it would centre the Vehicle. The interaction frames it instead.
    heroInteraction.attach(handle, deps.canvas);
  }

  mountView();

  function simulate(nowMs: number, dtMs: number): void {
    lastNowMs = nowMs;
    sim.frame(nowMs, dtMs);
    // With the view destroyed the interaction has no camera: it only keeps its clock and held line.
    heroInteraction.frame(nowMs);
    if (deps.announceRegion) flushAnnouncement(deps.announceRegion, nowMs);
  }

  return {
    destroy() {
      paused = true;
      setFramed(false);
      heroInteraction.detach();
      handle?.destroy();
      handle = undefined;
    },
    remount() {
      paused = false;
      if (handle !== undefined) return;
      mountView();
    },
    resize() {
      if (handle === undefined) return;
      handle.resize();
      // The tilted view fits the whole city again on a resize: zoom in and frame the Vehicle again.
      heroInteraction.resized();
    },
    isStill: () => sim.isIdle(),
    getCamera: () => heroInteraction.getCamera(),
    isFollowing: () => heroInteraction.isFollowing(),
    reloadMap(text) {
      const result = sim.reloadMap(text, lastNowMs);
      if (!result.ok) return result;
      heroInteraction.destinationSetBySim();
      const sentence = deps.engine.getGuidanceSentence();
      if (sentence !== "") heroInteraction.onGuidance(sentence);
      if (heroInteraction.isFollowing()) heroInteraction.followVehicle();
      return result;
    },
    adoptDestination(destination) {
      sim.adoptDestination(destination);
    },
    play() {
      if (!sim.isIdle()) return;
      sim.start();
      heroInteraction.followVehicle();
    },
    frame(nowMs, dtMs) {
      if (paused) return;
      simulate(nowMs, dtMs);
    },
    simulate,
  };
}
