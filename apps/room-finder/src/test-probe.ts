// Test_Probe: `window.__roomFinder`, installed only when the page address
// has the `test` query parameter. Browser checks read a snapshot of the page
// and set the visitor's position through it. The module is pure: the window
// object, the search string, the camera reader and the clock value are all
// injected, and it reads no clock and no global itself.
import type { Camera } from "@kit/index.js";

import type { Game, MoveOutcome } from "./game.js";

export interface ProbePlace {
  readonly id: string;
  readonly name: string;
  readonly x: number;
  readonly y: number;
}

export interface ProbeSnapshot {
  /** The Visitor_Position, or null before one is fed. */
  readonly position: { readonly x: number; readonly y: number; readonly headingDegrees: number } | null;
  /** The Destination: the Room id and name, or null parts when none (or a tapped spot). */
  readonly destination: { readonly id: string | null; readonly name: string | null };
  /** Length of the whole route in world units, or null with no route. */
  readonly routeLength: number | null;
  /** The Steps as text, in order. */
  readonly steps: readonly string[];
  readonly rerouteCount: number;
  /** The Full_Map camera, or null while the view is not mounted. */
  readonly camera: Readonly<Camera> | null;
}

export interface TestProbe {
  /** A fresh, frozen copy of the page state on every call. */
  getSnapshot(): ProbeSnapshot;
  /** Move the visitor to (x, y) and feed it to the engine. Never throws. */
  setPosition(x: number, y: number): void;
  /** Every Room on the floor, as frozen copies. */
  getPlaces(): readonly ProbePlace[];
}

export interface ProbeDeps {
  game: Game;
  /** The Full_Map camera now, or undefined while the view is not mounted. */
  getCamera: () => Camera | undefined;
  /** The clock value for a fed position; supplied by main.ts. */
  nowMs: () => number;
  /** Called with the outcome of `setPosition`, so the page can show a reroute line. */
  onMoved?: (outcome: MoveOutcome) => void;
}

/** Build the probe. Exposed for tests. */
export function createTestProbe(deps: ProbeDeps): TestProbe {
  const getSnapshot = (): ProbeSnapshot => {
    const engine = deps.game.getEngine();
    const position = engine?.getPosition();
    const destinationId = deps.game.getDestinationRoomId();
    const destinationRoom =
      destinationId === undefined ? undefined : deps.game.getRooms().find((room) => room.id === destinationId);
    const camera = deps.getCamera();
    const route = engine?.getRoute();
    return Object.freeze({
      position:
        position === undefined
          ? null
          : Object.freeze({ x: position.x, y: position.y, headingDegrees: position.headingDegrees }),
      destination: Object.freeze({ id: destinationId ?? null, name: destinationRoom?.name ?? null }),
      routeLength: route === undefined ? null : route.lengthWorldUnits,
      steps: Object.freeze(deps.game.getSteps().map((step) => step.text)),
      rerouteCount: engine?.getRerouteCount() ?? 0,
      camera: camera === undefined ? null : Object.freeze({ ...camera }),
    });
  };

  const setPosition = (x: number, y: number): void => {
    try {
      const outcome = deps.game.placeAt(x, y, deps.nowMs());
      deps.onMoved?.(outcome);
    } catch {
      // A probe call never throws into the page.
    }
  };

  const getPlaces = (): readonly ProbePlace[] =>
    Object.freeze(
      deps.game.getRooms().map((room) => Object.freeze({ id: room.id, name: room.name, x: room.x, y: room.y })),
    );

  return Object.freeze({ getSnapshot, setPosition, getPlaces });
}

/**
 * Install `target.__roomFinder` only when `search` (for example "?test") has
 * the `test` parameter. Otherwise nothing is set. Returns whether it was set.
 */
export function installTestProbe(target: { __roomFinder?: unknown }, deps: ProbeDeps, search: string): boolean {
  let wanted = false;
  try {
    wanted = new URLSearchParams(search).has("test");
  } catch {
    wanted = false;
  }
  if (!wanted) return false;
  target.__roomFinder = createTestProbe(deps);
  return true;
}
