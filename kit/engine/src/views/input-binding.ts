// Input binding: attaches pointer, wheel, touch and key listeners to a canvas,
// turns each event into a plain InputEvent, runs the pure reducer and applies
// the commands to a FullMap. It works on the canvas that is passed in, through
// structural types, and names no global of the host environment.

import type { FullMap, FullMapChange, FullMapSelectResult } from "./full-map.js";
import {
  createInputState,
  processEvents,
  type InputEvent,
  type InputState,
} from "./input-state-machine.js";
import { glideStep, releaseVelocity, zoomStep, type MotionSample, type Velocity } from "./input-motion.js";
import { isViewError, type ViewError } from "./view-errors.js";

/** The part of an event the binding reads. */
export interface BindableEvent {
  clientX?: number;
  clientY?: number;
  pointerId?: number;
  deltaY?: number;
  key?: string;
  timeStamp?: number;
  cancelable?: boolean;
  touches?: ArrayLike<{ identifier: number; clientX: number; clientY: number }>;
  preventDefault(): void;
}

/** The part of a canvas the binding uses. */
export interface BindableCanvas {
  addEventListener(type: string, listener: (event: BindableEvent) => void, options?: unknown): void;
  removeEventListener(type: string, listener: (event: BindableEvent) => void, options?: unknown): void;
  getBoundingClientRect(): { left: number; top: number };
  style: { touchAction?: string };
  setPointerCapture?(pointerId: number): void;
}

/** What the caller may want to see of each applied command. */
export interface InputBindingOptions {
  /** Called with the result of every command that changed the camera or moved focus. */
  onChange?: (change: FullMapChange | ViewError) => void;
  /** Called with the result of every selection (click or tap). */
  onSelectResult?: (result: FullMapSelectResult | ViewError) => void;
  /**
   * A frame service. With it the map glides on after a drag that is let go
   * while moving, and a zoom step of the wheel or a key is spread over a few
   * frames. Without it every command is applied at once, as it always was.
   */
  frames?: {
    request(callback: (timestampMs: number) => void): number;
    cancel(handle: number): void;
  };
  /** True while the user asks for less motion: no glide and no easing then. */
  reducedMotion?: () => boolean;
}

const PASSIVE_OFF = { passive: false };

/** How much of an eased zoom step is applied at the input itself, as milliseconds of easing. */
const FIRST_STEP_MS = 16;

/**
 * Attaches the listeners and returns a function that removes every listener
 * it added and restores the previous `touch-action` value.
 */
export function bindInput(
  canvas: BindableCanvas,
  view: FullMap,
  options: InputBindingOptions = {},
): () => void {
  let state: InputState = createInputState();
  const previousTouchAction = canvas.style.touchAction;
  canvas.style.touchAction = "none";

  const local = (event: BindableEvent): { x: number; y: number } => {
    const rect = canvas.getBoundingClientRect();
    return { x: (event.clientX ?? NaN) - rect.left, y: (event.clientY ?? NaN) - rect.top };
  };
  const stamp = (event: BindableEvent): number => event.timeStamp ?? 0;

  // --- motion on frames: the glide after a drag, and eased zoom steps ---
  const frames = options.frames;
  const moving = (): boolean => frames !== undefined && options.reducedMotion?.() !== true;
  let glide: { velocity: Velocity; from: { x: number; y: number } } | undefined;
  let easing: { remaining: number; anchor: { x: number; y: number } | null } | undefined;
  let frameHandle: number | undefined;
  let lastFrameMs: number | undefined;
  let samples: MotionSample[] = [];
  let dragged = false;

  const stopMotion = (): void => {
    glide = undefined;
    easing = undefined;
    if (frameHandle !== undefined) frames?.cancel(frameHandle);
    frameHandle = undefined;
    lastFrameMs = undefined;
  };

  /** True when the camera is where it was: the map met its limit, so the motion ends. */
  const held = (before: ReturnType<FullMap["getCamera"]>): boolean => {
    const after = view.getCamera();
    return after.centerX === before.centerX && after.centerY === before.centerY && after.zoom === before.zoom;
  };

  /** Moves the eased zoom and the glide on by `elapsed` milliseconds. */
  const advance = (elapsed: number): void => {
    if (easing !== undefined) {
      const step = zoomStep(easing.remaining, elapsed);
      if (step.factor !== 1) {
        const before = view.getCamera();
        const changed = view.applyCommand({ type: "zoom", anchor: easing.anchor, factor: step.factor });
        options.onChange?.(changed);
        easing = isViewError(changed) || held(before) || step.remaining === 0 ? undefined : { ...easing, remaining: step.remaining };
      } else if (step.remaining === 0) {
        easing = undefined;
      }
    }
    if (glide !== undefined) {
      const step = glideStep(glide.velocity, elapsed);
      if (step.dx !== 0 || step.dy !== 0) {
        const before = view.getCamera();
        const changed = view.applyCommand({ type: "pan", dx: step.dx, dy: step.dy, from: glide.from });
        options.onChange?.(changed);
        glide = isViewError(changed) || held(before) || step.done ? undefined : { ...glide, velocity: step.velocity };
      } else if (step.done) {
        glide = undefined;
      }
    }
  };

  const onMotionFrame = (timestampMs: number): void => {
    frameHandle = undefined;
    const elapsed = lastFrameMs === undefined ? 0 : timestampMs - lastFrameMs;
    lastFrameMs = timestampMs;
    advance(elapsed);
    if (glide !== undefined || easing !== undefined) frameHandle = frames?.request(onMotionFrame);
    else lastFrameMs = undefined;
  };

  const startMotion = (): void => {
    if (frames === undefined || frameHandle !== undefined) return;
    lastFrameMs = undefined;
    frameHandle = frames.request(onMotionFrame);
  };

  const run = (events: InputEvent[]): number => {
    const result = processEvents(state, events);
    state = result.state;
    // A zoom step of the wheel or of a key is eased; a pinch follows the fingers as it is.
    const stepped = events.every((e) => e.kind === "wheel" || e.kind === "keydown");
    for (const command of result.commands) {
      if (command.type === "select") {
        const selected = view.select({ x: command.x, y: command.y });
        options.onSelectResult?.(selected);
      } else if (command.type === "zoom" && stepped && moving() && command.factor > 0 && Number.isFinite(command.factor)) {
        glide = undefined;
        const fresh = easing === undefined;
        easing = { remaining: (easing?.remaining ?? 0) + Math.log(command.factor), anchor: command.anchor };
        // The first part of the step is applied at once, so the map answers the wheel in the same frame.
        if (fresh) advance(FIRST_STEP_MS);
        if (easing !== undefined) startMotion();
      } else {
        if (command.type === "pan") dragged = true;
        const changed = view.applyCommand(command);
        options.onChange?.(changed);
      }
    }
    return result.commands.length;
  };

  const pointer =
    (kind: "pointerdown" | "pointermove" | "pointerup") =>
    (event: BindableEvent): void => {
      const { x, y } = local(event);
      if (kind === "pointerdown" && event.pointerId !== undefined) {
        canvas.setPointerCapture?.(event.pointerId);
      }
      if (kind === "pointerdown") {
        // A press takes hold of the map: whatever was moving stops under the finger.
        stopMotion();
        samples = [];
        dragged = false;
      }
      if (kind !== "pointerup") samples.push({ x, y, timestampMs: stamp(event) });
      if (samples.length > 24) samples = samples.slice(-12);
      run([{ kind, x, y, timestampMs: stamp(event), pointerId: event.pointerId ?? 0 }]);
      if (kind === "pointerup") {
        const velocity = dragged && moving() ? releaseVelocity(samples, stamp(event)) : undefined;
        samples = [];
        dragged = false;
        if (velocity !== undefined) {
          glide = { velocity, from: { x, y } };
          startMotion();
        }
      }
    };

  const onPointerCancel = (): void => {
    state = createInputState();
    stopMotion();
    samples = [];
    dragged = false;
  };

  const onWheel = (event: BindableEvent): void => {
    event.preventDefault();
    const { x, y } = local(event);
    run([{ kind: "wheel", x, y, deltaY: event.deltaY ?? 0, timestampMs: stamp(event) }]);
  };

  const onTouch = (event: BindableEvent): void => {
    if (event.cancelable !== false) event.preventDefault();
    const rect = canvas.getBoundingClientRect();
    // Two fingers, or a new touch, take over from a glide.
    if ((event.touches?.length ?? 0) > 1) stopMotion();
    const touches = Array.from(event.touches ?? [], (t) => ({
      id: t.identifier,
      x: t.clientX - rect.left,
      y: t.clientY - rect.top,
    }));
    run([{ kind: "touchmove", touches, timestampMs: stamp(event) }]);
  };

  const onKeyDown = (event: BindableEvent): void => {
    if (typeof event.key !== "string") return;
    const used = run([{ kind: "keydown", key: event.key, timestampMs: stamp(event) }]);
    if (used > 0) event.preventDefault();
  };

  const listeners: [string, (event: BindableEvent) => void, unknown?][] = [
    ["pointerdown", pointer("pointerdown")],
    ["pointermove", pointer("pointermove")],
    ["pointerup", pointer("pointerup")],
    ["pointercancel", onPointerCancel],
    ["wheel", onWheel, PASSIVE_OFF],
    ["touchstart", onTouch, PASSIVE_OFF],
    ["touchmove", onTouch, PASSIVE_OFF],
    ["touchend", onTouch, PASSIVE_OFF],
    ["touchcancel", onTouch, PASSIVE_OFF],
    ["keydown", onKeyDown],
  ];
  for (const [type, listener, opts] of listeners) canvas.addEventListener(type, listener, opts);

  let removed = false;
  return () => {
    if (removed) return;
    removed = true;
    stopMotion();
    for (const [type, listener, opts] of listeners) canvas.removeEventListener(type, listener, opts);
    canvas.style.touchAction = previousTouchAction;
  };
}
