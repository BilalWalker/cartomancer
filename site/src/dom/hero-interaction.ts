import type {
  Destination,
  Engine,
  FullMapSelection,
  LiveRegionElement,
} from "@kit/index.js";
import { classifyNoWayCause, roadSegments } from "../../../apps/city-run/src/no-way-cause.js";
import { noWay } from "../../../apps/city-run/src/voice.js";
import { lakeLine } from "../core/lake-line.js";
import type { GuidanceController } from "../core/guidance-hold.js";
import { createCameraReturn } from "./camera-return.js";
import type { CameraReturn } from "./camera-return.js";
import { createHeroCamera } from "./hero-camera.js";
import type { HeroCamera, HeroCameraDeps, HeroCameraHandle } from "./hero-camera.js";
import type { HeroZoomAttachment } from "./hero-zoom.js";
import type { VehicleSim } from "./vehicle-sim.js";

/**
 * The engine-style sentence handed to the lake line. The engine has no call that answers
 * "is this spot in a blocked area", so this one sentence is written here in the engine's wording.
 */
export const LAKE_ENGINE_MESSAGE = "The selected spot is in a blocked area, so no destination was set.";

/** A press that moves less than this many CSS pixels is a click, not a drag (Requirement 3.7). */
export const CLICK_MAX_MOVE_PX = 5;

/** Keys of the kit's full map that move or zoom the camera. */
const ZOOM_KEYS = "+=-_";
const CAMERA_KEYS = new Set(["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", ...ZOOM_KEYS]);

export type InteractionEngine = Pick<
  Engine,
  "setDestination" | "clearDestination" | "getGuidanceSentence" | "getMap" | "getBlockedRoads"
>;

/** The part of the kit's FullMapHandle the interaction uses. */
export interface InteractionHandle extends HeroCameraHandle {
  select?(screenPoint: { x: number; y: number }): unknown;
}

/** What the interaction needs of the wheel, touch and button controls (dom/hero-zoom.ts). */
export interface InteractionZoom {
  attach(attachment: HeroZoomAttachment): void;
  detach(): void;
}

/** The part of the canvas the interaction listens on. */
export interface InteractionCanvas {
  clientWidth: number;
  clientHeight: number;
  style?: { touchAction?: string };
  getBoundingClientRect?(): { left: number; top: number };
  addEventListener?(type: string, listener: (event: InputLike) => void, options?: unknown): void;
  removeEventListener?(type: string, listener: (event: InputLike) => void, options?: unknown): void;
}

/** The fields of a pointer, wheel, touch or key event the interaction reads. */
export interface InputLike {
  clientX?: number;
  clientY?: number;
  key?: string;
}

export interface HeroInteractionDeps {
  engine: InteractionEngine;
  sim: Pick<VehicleSim, "getDestination" | "adoptDestination" | "getVehicle">;
  line: GuidanceController;
  /** Offers text to the polite live region through the 2-second throttle. */
  announce(text: string, nowMs: number): void;
  /** What the camera needs to frame the Vehicle. */
  framing?: {
    blockWidth: number | undefined;
    /** The camera the view opens with, for when the view cannot be read yet. */
    fitCamera?: HeroCameraDeps["fitCamera"];
  };
  /** The wheel, touch and zoom-button controls, bound to each fresh mount. */
  zoom?: InteractionZoom;
  /** A click, a tap or the Enter key of the visitor set a destination (the Click_Hint goes). */
  onVisitorDestination?(): void;
  /** The camera was read back at the Follow_Range with the Vehicle on its row (the Framed_Gate opens). */
  onFramed?(): void;
  /** A resize made the drawn view unframed again (the Framed_Gate closes until `onFramed`). */
  onUnframed?(): void;
}

export interface HeroInteraction {
  /** Pass as the full map's `onSelect`. */
  onSelect(selection: FullMapSelection): void;
  /** Pass as `onGuidance`. */
  onGuidance(sentence: string): void;
  /**
   * Pass as the full map's `liveRegion`. The kit writes its focus announcements ("Focused place:
   * ...") into it; they go to the throttled live region. Guidance sentences it also writes are
   * dropped here because `onGuidance` already shows them.
   */
  liveRegion: LiveRegionElement;
  /** A destination was set by the simulation (arrival): the held line, if any, ends. */
  destinationSetBySim(): void;
  /** Once per frame, with the frame loop's time. */
  frame(nowMs: number): void;
  /** Binds the camera, the camera return and the input listeners to a freshly mounted handle, and frames the Vehicle. */
  attach(handle: InteractionHandle, canvas: InteractionCanvas): void;
  /** The canvas changed size: zoom and frame again. */
  resized(): void;
  /** Frame the Vehicle from the next frame (Play, or the visitor's follow key). */
  followVehicle(): void;
  /** The Hero's copy of the camera (for the test probe), or undefined. */
  getCamera: HeroCamera["getCamera"];
  /** True while the camera frames the Vehicle every frame. */
  isFollowing(): boolean;
  /** Unbinds them (the Hero was destroyed). */
  detach(): void;
}

export function createHeroInteraction(deps: HeroInteractionDeps): HeroInteraction {
  const { engine, sim, line } = deps;
  let nowMs = 0;
  let probe: { selection?: FullMapSelection } | undefined;
  let handle: InteractionHandle | undefined;
  let camera: CameraReturn | undefined;
  let framing: HeroCamera | undefined;
  let unbind: (() => void) | undefined;

  const classify = (reason: Parameters<typeof classifyNoWayCause>[0]): "lake" | "other" => {
    const map = engine.getMap();
    if (!map) return "other";
    return classifyNoWayCause(reason, engine.getBlockedRoads(), map.blockedAreas, roadSegments(map.nodes, map.roads));
  };

  function handleSelection(selection: FullMapSelection): void {
    if (selection.kind === "point") {
      const lake = lakeLine(engine, selection.point, LAKE_ENGINE_MESSAGE);
      if (lake !== undefined) {
        line.showHeld(lake, nowMs);
        return;
      }
    }
    const target: Destination =
      selection.kind === "place" ? { placeId: selection.placeId } : { point: selection.point };
    const previous = sim.getDestination();
    const answer = engine.setDestination(target);
    if ("parts" in answer) {
      sim.adoptDestination(target);
      line.release(nowMs);
      line.setSentence(engine.getGuidanceSentence(), nowMs);
      deps.onVisitorDestination?.();
      return;
    }
    // The engine replaced its state with the answer; put the earlier destination back.
    if (previous !== undefined) engine.setDestination(previous);
    else engine.clearDestination();
    const cause = "reason" in answer ? classify(answer.reason) : "other";
    line.showHeld(noWay(cause, answer.message), nowMs);
  }

  /** The ground point under a screen point, found with the view's own selection and no side effect. */
  function groundAt(screen: { x: number; y: number }): { x: number; y: number } | undefined {
    if (handle === undefined || typeof handle.select !== "function") return undefined;
    probe = {};
    try {
      handle.select(screen);
      const selection = probe.selection;
      return selection?.kind === "point" ? selection.point : undefined;
    } finally {
      probe = undefined;
    }
  }

  function bindInput(
    canvas: InteractionCanvas,
    returning: CameraReturn,
    framing: HeroCamera,
  ): (() => void) | undefined {
    if (typeof canvas.addEventListener !== "function" || typeof canvas.removeEventListener !== "function") {
      return undefined;
    }
    let down: { x: number; y: number } | undefined;
    let dragging = false;
    const note = (): void => {
      framing.visitorInput();
      returning.noteInput(nowMs);
    };
    const listeners: [string, (event: InputLike) => void][] = [
      [
        "pointerdown",
        (e) => {
          down = { x: e.clientX ?? 0, y: e.clientY ?? 0 };
          dragging = false;
        },
      ],
      [
        "pointermove",
        (e) => {
          if (down === undefined) return;
          if (!dragging) dragging = Math.hypot((e.clientX ?? 0) - down.x, (e.clientY ?? 0) - down.y) > CLICK_MAX_MOVE_PX;
          if (dragging) note();
        },
      ],
      [
        "pointerup",
        () => {
          if (dragging) note();
          down = undefined;
          dragging = false;
        },
      ],
      [
        "pointercancel",
        () => {
          down = undefined;
          dragging = false;
        },
      ],
      [
        "keydown",
        (e) => {
          if (typeof e.key !== "string") return;
          // The kit's follow key would centre the Vehicle: it asks for the framed view instead.
          if (e.key === "f" || e.key === "F") framing.followNow();
          else if (CAMERA_KEYS.has(e.key)) note();
        },
      ],
    ];
    for (const [type, listener] of listeners) canvas.addEventListener(type, listener);
    return () => {
      for (const [type, listener] of listeners) canvas.removeEventListener?.(type, listener);
    };
  }

  const liveRegion: LiveRegionElement = {
    setAttribute() {},
    removeAttribute() {},
    get textContent(): string | null {
      return "";
    },
    set textContent(text: string | null) {
      if (text === null || text === "" || text === engine.getGuidanceSentence()) return;
      deps.announce(text, nowMs);
    },
  };

  return {
    onSelect(selection) {
      if (probe !== undefined) {
        probe.selection = selection;
        return;
      }
      handleSelection(selection);
    },
    onGuidance(sentence) {
      line.setSentence(sentence, nowMs);
    },
    liveRegion,
    destinationSetBySim() {
      line.release(nowMs);
    },
    frame(now) {
      nowMs = now;
      line.tick(now);
      framing?.frame();
      camera?.tick(now);
    },
    attach(next, canvas) {
      unbind?.();
      deps.zoom?.detach();
      handle = next;
      const heroCamera = createHeroCamera({
        handle: next,
        size: () => {
          const { clientWidth: width, clientHeight: height } = canvas;
          return width > 0 && height > 0 ? { width, height } : undefined;
        },
        vehicle: () => {
          const car = sim.getVehicle();
          return { x: car.x, y: car.y };
        },
        groundAt,
        blockWidth: deps.framing?.blockWidth,
        fitCamera: deps.framing?.fitCamera,
        onFramed: deps.onFramed,
        onUnframed: deps.onUnframed,
      });
      framing = heroCamera;
      const returning = createCameraReturn({
        handle: { pan: (dx, dy) => heroCamera.glideBy(dx, dy) },
        vehicleOffset: () => heroCamera.vehicleOffset(),
        onArrived: () => heroCamera.followNow(),
      });
      camera = returning;
      unbind = bindInput(canvas, returning, heroCamera);
      deps.zoom?.attach({
        handle: next,
        canvas,
        visitorInput: () => heroCamera.visitorInput(),
        noteInput: () => returning.noteInput(nowMs),
      });
      // Frame before the kit's first draw: the first call moves the view, the second reads it back.
      heroCamera.frame();
      heroCamera.frame();
    },
    resized() {
      framing?.resized();
    },
    followVehicle() {
      framing?.followNow();
    },
    getCamera: () => framing?.getCamera(),
    isFollowing: () => framing?.isFollowing() ?? false,
    detach() {
      unbind?.();
      unbind = undefined;
      deps.zoom?.detach();
      camera = undefined;
      framing = undefined;
      handle = undefined;
    },
  };
}
