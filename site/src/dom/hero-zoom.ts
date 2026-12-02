// The Hero's wheel, touch and zoom-button controls (Decision D10, Requirements 3.1 to 3.3, 3.13 to 3.18).
// The kit's input binding turns a plain wheel into a zoom and one finger into a pan, and it
// cancels every touch event. It cannot be told otherwise, so these listeners sit on the Hero
// section in the capture phase and stop the events aimed at the canvas before the kit sees them.
// A plain wheel and one finger are left to the browser (the page scrolls); Ctrl+wheel, two
// fingers and the two buttons move the map through the kit's own `pan` and `zoomAt`.
// This module reads no clock: the hint is hidden through an injected `schedule`.
import { HINT_MS, touchAction, wheelAction, ZOOM_BUTTON_FACTOR } from "../core/hero-zoom.js";
import type { HintRule, Point2 } from "../core/hero-zoom.js";
import { pageVoice } from "../core/page-voice.js";

/** A press that moves less than this many CSS pixels is a tap (the same limit as a mouse click). */
export const TAP_MAX_MOVE_PX = 5;

/** The fields of a touch, wheel or pointer event the guards read. */
export interface GuardEvent {
  type?: string;
  target?: unknown;
  ctrlKey?: boolean;
  deltaY?: number;
  deltaMode?: number;
  clientX?: number;
  clientY?: number;
  pointerType?: string;
  cancelable?: boolean;
  touches?: ArrayLike<{ identifier: number; clientX: number; clientY: number }>;
  changedTouches?: ArrayLike<{ identifier: number; clientX: number; clientY: number }>;
  preventDefault(): void;
  stopPropagation(): void;
}

export interface GuardTarget {
  addEventListener(type: string, listener: (event: GuardEvent) => void, options?: unknown): void;
  removeEventListener(type: string, listener: (event: GuardEvent) => void, options?: unknown): void;
}

export interface ZoomCanvas {
  clientWidth: number;
  clientHeight: number;
  style?: { touchAction?: string };
  getBoundingClientRect?(): { left: number; top: number };
}

/** The part of the kit's full-map handle the controls use. */
export interface ZoomHandle {
  pan?(dx: number, dy: number, from?: Point2): unknown;
  zoomAt?(anchor: Point2, factor: number): unknown;
  select?(screenPoint: Point2): unknown;
}

export interface ButtonLike {
  addEventListener(type: string, listener: () => void): void;
  removeEventListener(type: string, listener: () => void): void;
}

export interface HintSlot {
  textContent: string | null;
  hidden: boolean;
}

export interface HeroZoomDeps {
  /** The Hero section element: the guards listen on it, in the capture phase. */
  section: GuardTarget;
  buttons?: { zoomIn: ButtonLike; zoomOut: ButtonLike };
  hint?: HintSlot;
  rules: { wheel: HintRule; touch: HintRule };
  /** Offers hint text to the polite live region. */
  announce(text: string): void;
  /** Runs `fn` after `ms` milliseconds (main.ts passes `window.setTimeout`). */
  schedule(ms: number, fn: () => void): void;
}

export interface HeroZoomAttachment {
  handle: ZoomHandle;
  canvas: ZoomCanvas;
  /** The visitor moved the camera: stop framing the Vehicle. */
  visitorInput(): void;
  /** The visitor moved the camera: restart the camera-return timer. */
  noteInput(): void;
}

export interface HeroZoom {
  /** Binds the guards and the buttons to a freshly mounted view. Safe to call again after a remount. */
  attach(attachment: HeroZoomAttachment): void;
  /** Removes every listener. */
  detach(): void;
}

const NON_PASSIVE_CAPTURE = { capture: true, passive: false };
const TOUCH_EVENTS = ["touchstart", "touchmove", "touchend", "touchcancel"] as const;
const POINTER_EVENTS = ["pointerdown", "pointermove", "pointerup", "pointercancel"] as const;

export function createHeroZoom(deps: HeroZoomDeps): HeroZoom {
  let unbind: (() => void) | undefined;

  function showHint(text: string): void {
    if (deps.hint !== undefined) {
      deps.hint.textContent = text;
      deps.hint.hidden = false;
      const slot = deps.hint;
      deps.schedule(HINT_MS, () => {
        slot.hidden = true;
      });
    }
    deps.announce(text);
  }

  function bind(attachment: HeroZoomAttachment): () => void {
    const { handle, canvas } = attachment;
    const local = (x: number, y: number): Point2 => {
      const rect = canvas.getBoundingClientRect?.() ?? { left: 0, top: 0 };
      return { x: x - rect.left, y: y - rect.top };
    };
    const note = (): void => {
      attachment.visitorInput();
      attachment.noteInput();
    };
    const aimedAtCanvas = (event: GuardEvent): boolean => event.target === canvas;

    const onWheel = (event: GuardEvent): void => {
      if (!aimedAtCanvas(event)) return;
      event.stopPropagation();
      const action = wheelAction(event);
      if (action.kind === "scroll") {
        if (deps.rules.wheel.shouldShow()) showHint(pageVoice.zoomHint());
        return;
      }
      event.preventDefault();
      handle.zoomAt?.(local(event.clientX ?? 0, event.clientY ?? 0), action.factor);
      note();
    };

    // One finger: left to the browser, so the page scrolls. A press and release that moves
    // less than TAP_MAX_MOVE_PX is a tap and selects the place under it. Two fingers: the map.
    let tap: { start: Point2; moved: boolean } | undefined;
    let pair: [{ id: number; at: Point2 }, { id: number; at: Point2 }] | undefined;

    const positions = (event: GuardEvent): Array<{ id: number; at: Point2 }> =>
      Array.from(event.touches ?? [], (t) => ({ id: t.identifier, at: local(t.clientX, t.clientY) }));

    const onTouch = (event: GuardEvent): void => {
      if (!aimedAtCanvas(event)) return;
      event.stopPropagation();
      const type = event.type;
      const touches = positions(event);
      const cancelable = event.cancelable !== false;
      if (type === "touchstart") {
        tap = touches.length === 1 ? { start: touches[0]!.at, moved: false } : undefined;
        if (touches.length === 2) {
          if (cancelable) event.preventDefault();
          pair = [touches[0]!, touches[1]!];
        } else {
          pair = undefined;
        }
      } else if (type === "touchmove") {
        if (touches.length === 1) {
          const now = touches[0]!.at;
          if (tap !== undefined && !tap.moved) {
            tap.moved = Math.hypot(now.x - tap.start.x, now.y - tap.start.y) >= TAP_MAX_MOVE_PX;
          }
          if (deps.rules.touch.shouldShow()) showHint(pageVoice.touchHint());
        } else if (touches.length === 2) {
          tap = undefined;
          const [a, b] = [touches[0]!, touches[1]!];
          if (cancelable) {
            event.preventDefault();
            const beforeA = pair?.find((p) => p.id === a.id);
            const beforeB = pair?.find((p) => p.id === b.id);
            if (beforeA !== undefined && beforeB !== undefined) {
              const move = touchAction([beforeA.at, beforeB.at], [a.at, b.at]);
              // Under the tilted view the kit keeps the ground point under `from` under `from` + move.
              handle.pan?.(move.dx, move.dy, { x: move.midpoint.x - move.dx, y: move.midpoint.y - move.dy });
              handle.zoomAt?.(move.midpoint, move.factor);
              note();
            }
          }
          pair = [a, b];
        } else {
          tap = undefined;
          pair = undefined;
        }
      } else if (type === "touchend") {
        const lifted = event.changedTouches?.[0];
        if (touches.length === 0 && tap !== undefined && !tap.moved && lifted !== undefined) {
          const end = local(lifted.clientX, lifted.clientY);
          if (Math.hypot(end.x - tap.start.x, end.y - tap.start.y) < TAP_MAX_MOVE_PX) handle.select?.(end);
        }
        pair = undefined;
        tap = undefined;
      } else {
        tap = undefined;
        pair = undefined;
      }
    };

    // Touch pointer events must not reach the kit either: it would pan with one finger.
    const onPointer = (event: GuardEvent): void => {
      if (!aimedAtCanvas(event) || event.pointerType !== "touch") return;
      event.stopPropagation();
    };

    const section = deps.section;
    section.addEventListener("wheel", onWheel, NON_PASSIVE_CAPTURE);
    for (const type of TOUCH_EVENTS) section.addEventListener(type, onTouch, NON_PASSIVE_CAPTURE);
    for (const type of POINTER_EVENTS) section.addEventListener(type, onPointer, NON_PASSIVE_CAPTURE);
    if (canvas.style !== undefined) canvas.style.touchAction = "pan-y";

    const press = (factor: number) => (): void => {
      handle.zoomAt?.({ x: canvas.clientWidth / 2, y: canvas.clientHeight / 2 }, factor);
      note();
    };
    const zoomIn = press(ZOOM_BUTTON_FACTOR);
    const zoomOut = press(1 / ZOOM_BUTTON_FACTOR);
    deps.buttons?.zoomIn.addEventListener("click", zoomIn);
    deps.buttons?.zoomOut.addEventListener("click", zoomOut);

    return () => {
      section.removeEventListener("wheel", onWheel, NON_PASSIVE_CAPTURE);
      for (const type of TOUCH_EVENTS) section.removeEventListener(type, onTouch, NON_PASSIVE_CAPTURE);
      for (const type of POINTER_EVENTS) section.removeEventListener(type, onPointer, NON_PASSIVE_CAPTURE);
      deps.buttons?.zoomIn.removeEventListener("click", zoomIn);
      deps.buttons?.zoomOut.removeEventListener("click", zoomOut);
    };
  }

  return {
    attach(attachment) {
      unbind?.();
      unbind = bind(attachment);
    },
    detach() {
      unbind?.();
      unbind = undefined;
    },
  };
}
