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
import { createVehicleOffset } from "./vehicle-offset.js";
import type { VehicleSim } from "./vehicle-sim.js";

/**
 * The engine-style sentence handed to the lake line. The engine has no call that answers
 * "is this spot in a blocked area", so this one sentence is written here in the engine's wording.
 */
export const LAKE_ENGINE_MESSAGE = "The selected spot is in a blocked area, so no destination was set.";

/** A press that moves less than this many CSS pixels is a click, not a drag (Requirement 3.7). */
export const CLICK_MAX_MOVE_PX = 5;

/** Keys of the kit's full map that move or zoom the camera. */
const CAMERA_KEYS = new Set(["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "+", "=", "-", "_", "Home", "f", "F"]);

export type InteractionEngine = Pick<
  Engine,
  "setDestination" | "clearDestination" | "getGuidanceSentence" | "getMap" | "getBlockedRoads"
>;

/** The part of the kit's FullMapHandle the interaction uses. */
export interface InteractionHandle {
  pan(dx: number, dy: number): unknown;
  follow(): unknown;
  select?(screenPoint: { x: number; y: number }): unknown;
}

/** The part of the canvas the interaction listens on. */
export interface InteractionCanvas {
  clientWidth: number;
  clientHeight: number;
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
  tiltAngleDegrees: number;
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
  /** Binds the camera return and the input listeners to a freshly mounted handle. */
  attach(handle: InteractionHandle, canvas: InteractionCanvas): void;
  /** Unbinds them (the Hero was destroyed). */
  detach(): void;
}

export function createHeroInteraction(deps: HeroInteractionDeps): HeroInteraction {
  const { engine, sim, line } = deps;
  let nowMs = 0;
  let probe: { selection?: FullMapSelection } | undefined;
  let handle: InteractionHandle | undefined;
  let camera: CameraReturn | undefined;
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

  function bindInput(canvas: InteractionCanvas, returning: CameraReturn): (() => void) | undefined {
    if (typeof canvas.addEventListener !== "function" || typeof canvas.removeEventListener !== "function") {
      return undefined;
    }
    let down: { x: number; y: number } | undefined;
    let dragging = false;
    const note = (): void => returning.noteInput(nowMs);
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
      ["wheel", note],
      ["touchmove", note],
      [
        "keydown",
        (e) => {
          if (typeof e.key === "string" && CAMERA_KEYS.has(e.key)) note();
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
      camera?.tick(now);
    },
    attach(next, canvas) {
      unbind?.();
      handle = next;
      camera = createCameraReturn({
        handle: next,
        vehicleOffset: createVehicleOffset({
          groundAt,
          size: () => ({ width: canvas.clientWidth, height: canvas.clientHeight }),
          vehicle: () => {
            const car = sim.getVehicle();
            return { x: car.x, y: car.y };
          },
          tiltAngleDegrees: deps.tiltAngleDegrees,
        }),
      });
      unbind = bindInput(canvas, camera);
    },
    detach() {
      unbind?.();
      unbind = undefined;
      camera = undefined;
      handle = undefined;
    },
  };
}
