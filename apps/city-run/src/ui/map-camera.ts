// Turning and tilting the full map: four buttons in the overlay, the keys
// Q and E (turn) and Page Up and Page Down (tilt), a fifth button and the
// key V for the map from straight above, and a drag with the
// right mouse button on the map (sideways turns, up and down tilts).
// It only asks; the views decide what a turn or a tilt does. No clock.

export interface MapCameraTarget {
  addEventListener(type: string, listener: (event: never) => void): void;
  removeEventListener(type: string, listener: (event: never) => void): void;
}

export interface MapCameraDeps {
  /** Finds an element by id; a missing one is left out. */
  find(id: string): MapCameraTarget | null | undefined;
  /** Receives the keys. */
  win: MapCameraTarget;
  /** The full map's canvas, for the right-button drag. */
  canvas: Partial<MapCameraTarget>;
  /** True while the overlay is open; nothing happens while it is closed. */
  isOpen(): boolean;
  turn(degrees: number): void;
  tilt(degrees: number): void;
  /** Changes between the tilted map and the map from straight above. Left out: there is no such choice. */
  flat?(): void;
}

export const MAP_CAMERA_IDS = {
  turnLeft: "map-turn-left",
  turnRight: "map-turn-right",
  tiltMore: "map-tilt-more",
  tiltLess: "map-tilt-less",
  flat: "map-flat",
} as const;

/** One press of a button or key turns the map this far, or tilts it this far. */
export const TURN_STEP_DEGREES = 15;
export const TILT_STEP_DEGREES = 5;
/** A right-button drag: degrees for each CSS pixel moved. */
export const DRAG_TURN_PER_PX = 0.35;
export const DRAG_TILT_PER_PX = 0.15;

interface KeyLike {
  code: string;
  preventDefault?(): void;
}

interface PointerLike {
  button?: number;
  clientX: number;
  clientY: number;
  pointerId?: number;
  preventDefault?(): void;
}

/** Binds the controls; returns the function that removes every listener. */
export function bindMapCamera(deps: MapCameraDeps): () => void {
  const undo: (() => void)[] = [];
  const on = (target: Partial<MapCameraTarget> | null | undefined, type: string, listener: (event: never) => void): void => {
    if (target === null || target === undefined) return;
    if (typeof target.addEventListener !== "function" || typeof target.removeEventListener !== "function") return;
    target.addEventListener(type, listener);
    undo.push(() => target.removeEventListener?.(type, listener));
  };
  const act = (run: () => void): void => {
    if (deps.isOpen()) run();
  };

  const presses: [string, () => void][] = [
    [MAP_CAMERA_IDS.turnLeft, () => deps.turn(-TURN_STEP_DEGREES)],
    [MAP_CAMERA_IDS.turnRight, () => deps.turn(TURN_STEP_DEGREES)],
    [MAP_CAMERA_IDS.tiltMore, () => deps.tilt(TILT_STEP_DEGREES)],
    [MAP_CAMERA_IDS.tiltLess, () => deps.tilt(-TILT_STEP_DEGREES)],
    [MAP_CAMERA_IDS.flat, () => deps.flat?.()],
  ];
  for (const [id, run] of presses) on(deps.find(id), "click", (() => act(run)) as (event: never) => void);

  const keys: Record<string, () => void> = {
    KeyQ: () => deps.turn(-TURN_STEP_DEGREES),
    KeyE: () => deps.turn(TURN_STEP_DEGREES),
    PageUp: () => deps.tilt(TILT_STEP_DEGREES),
    PageDown: () => deps.tilt(-TILT_STEP_DEGREES),
    KeyV: () => deps.flat?.(),
  };
  on(deps.win, "keydown", ((event: KeyLike) => {
    const run = keys[event.code];
    if (run === undefined || !deps.isOpen()) return;
    event.preventDefault?.();
    run();
  }) as (event: never) => void);

  // Right-button drag on the map.
  let last: { x: number; y: number } | undefined;
  on(deps.canvas, "contextmenu", ((event: PointerLike) => event.preventDefault?.()) as (event: never) => void);
  on(deps.canvas, "pointerdown", ((event: PointerLike) => {
    if (event.button !== 2 || !deps.isOpen()) return;
    last = { x: event.clientX, y: event.clientY };
    event.preventDefault?.();
  }) as (event: never) => void);
  on(deps.win, "pointermove", ((event: PointerLike) => {
    if (last === undefined) return;
    const dx = event.clientX - last.x;
    const dy = event.clientY - last.y;
    last = { x: event.clientX, y: event.clientY };
    if (dx !== 0) deps.turn(dx * DRAG_TURN_PER_PX);
    if (dy !== 0) deps.tilt(-dy * DRAG_TILT_PER_PX);
  }) as (event: never) => void);
  const stop = (() => {
    last = undefined;
  }) as (event: never) => void;
  on(deps.win, "pointerup", stop);
  on(deps.win, "pointercancel", stop);

  return () => {
    for (const remove of undo) remove();
    undo.length = 0;
    last = undefined;
  };
}
