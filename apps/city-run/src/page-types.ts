// Types of the page wiring. Every browser object is a structural type, so
// the wiring runs in Node with stubs.
import type { Engine } from "@kit/index.js";

import type { Game } from "./game.js";
import type { Car } from "./driving/car.js";
import type { Controls } from "./input/controls.js";
import type { KeyTarget } from "./input/bind-keyboard.js";
import type { KeyboardState } from "./input/keyboard.js";
import type { TouchState } from "./input/touch.js";
import type { Hud } from "./ui/hud.js";
import type { Mounts } from "./views.js";

/** The part of `document` that the page uses. */
export interface PageDoc {
  getElementById(id: string): unknown;
  readonly activeElement: unknown;
  createElement(tag: string): unknown;
}

export interface ResizeTarget {
  addEventListener(type: "resize", listener: () => void): void;
  removeEventListener(type: "resize", listener: () => void): void;
}

/** The part of `window` that the page uses. */
export type PageWindow = KeyTarget & ResizeTarget;

export interface PageDeps {
  engine: Engine;
  cityText: string;
  seed: number;
  doc: PageDoc;
  win: PageWindow;
  requestFrame(callback: () => void): number;
  cancelFrame(handle: number): void;
  now(): number;
  /** Kit mount functions; the real ones when left out. */
  mounts?: Partial<Mounts>;
  /** Runs a function after the current event handler. Default: queueMicrotask. */
  queueTask?: (task: () => void) => void;
}

/** Controls used instead of the keyboard and the touch buttons (tests, Test_Probe). */
export type ControlsOverride = (car: Car) => Controls;

export interface Page {
  /** Starts the frame loop. */
  start(): void;
  /** Stops the frame loop. */
  stop(): void;
  isRunning(): boolean;
  /** Removes every listener, stops the loop and destroys the views. */
  dispose(): void;
  /** Undefined when the map failed to load. */
  getGame(): Game | undefined;
  getHud(): Hud;
  getEngine(): Engine;
  isOverlayOpen(): boolean;
  getKeyboardState(): KeyboardState;
  getTouchState(): TouchState;
  setControlsOverride(override: ControlsOverride | undefined): void;
}
