// The full-map overlay: opens on M or the map button, closes on Escape or
// the Close button, moves focus in and gives it back, and keeps Tab inside
// while open. Structural elements, no clock, no global listeners.
//
// Driving keys are NOT handled here. Contract (Req 3.3): while the overlay
// is open the keyboard binding is inactive, so main.ts wires
// `bindKeyboard(window, state, () => !overlay.isOpen())`.
import { followMeLabel, showWholeCityLabel } from "../voice.js";
import { ELEMENT_IDS } from "./ids.js";

export interface Focusable {
  focus(): void;
}

export interface ClickTarget extends Focusable {
  addEventListener(type: "click", listener: () => void): void;
  removeEventListener(type: "click", listener: () => void): void;
}

export interface MapOverlayElements {
  overlay: { hidden: boolean; contains(node: unknown): boolean };
  canvas: Focusable;
  closeButton: ClickTarget;
  /**
   * The last control of the overlay in Tab order, where Tab wraps back to
   * the map. Without one the Close button is the last.
   */
  lastControl?: Focusable;
  openButton: ClickTarget;
  /** Switches between the whole city and the view that follows the player; its text names the next switch. */
  wholeButton: ClickTarget & { textContent: string | null };
  doc: { activeElement: unknown };
  /**
   * The page runs game.setOverlayOpen(true), then views.openFullMap(canvas).
   * Returns whether the full map mounted.
   */
  onOpen: () => boolean;
  /** The page runs views.closeFullMap(), then game.setOverlayOpen(false). */
  onClose: () => void;
  /** The page shows the whole city ("whole") or zooms in on the player and follows ("follow"). */
  onMode: (mode: OverlayMode) => void;
}

/** The id of the overlay's last control in Tab order: the "From above" button. */
export const LAST_CONTROL_ID = "map-flat";

/** What the open full map shows. It opens on "follow". */
export type OverlayMode = "follow" | "whole";

/** Resolve the overlay elements by id; throws a plain Error naming a missing id. */
export function mapOverlayElementsFrom(
  doc: { getElementById(id: string): unknown; activeElement: unknown },
  handlers: { onOpen: () => boolean; onClose: () => void; onMode: (mode: OverlayMode) => void },
): MapOverlayElements {
  const need = <T>(id: string): T => {
    const found = doc.getElementById(id);
    if (!found) throw new Error(`The page is missing the element "${id}".`);
    return found as T;
  };
  return {
    overlay: need(ELEMENT_IDS.mapOverlay),
    canvas: need(ELEMENT_IDS.fullMap),
    closeButton: need(ELEMENT_IDS.mapClose),
    // The camera buttons come after Close on the page; the last of them ends the Tab order.
    ...(doc.getElementById(LAST_CONTROL_ID) ? { lastControl: doc.getElementById(LAST_CONTROL_ID) as Focusable } : {}),
    openButton: need(ELEMENT_IDS.mapButton),
    wholeButton: need(ELEMENT_IDS.mapWhole),
    doc,
    onOpen: handlers.onOpen,
    onClose: handlers.onClose,
    onMode: handlers.onMode,
  };
}

export class MapOverlay {
  private readonly els: MapOverlayElements;
  private opened = false;
  private opener: unknown = null;
  private readonly openListener = (): void => {
    this.open();
  };
  private readonly closeListener = (): void => this.close();
  private readonly wholeListener = (): void => this.toggleMode();
  private mode: OverlayMode = "follow";

  constructor(elements: MapOverlayElements) {
    this.els = elements;
    this.els.openButton.addEventListener("click", this.openListener);
    this.els.closeButton.addEventListener("click", this.closeListener);
    this.els.wholeButton.addEventListener("click", this.wholeListener);
    this.showLabel();
  }

  isOpen(): boolean {
    return this.opened;
  }

  getMode(): OverlayMode {
    return this.mode;
  }

  /** Switches between the whole city and the player-centred view. Does nothing while closed. */
  toggleMode(): void {
    if (!this.opened) return;
    this.mode = this.mode === "follow" ? "whole" : "follow";
    this.showLabel();
    this.els.onMode(this.mode);
  }

  /** The button names what pressing it does next. */
  private showLabel(): void {
    this.els.wholeButton.textContent = this.mode === "follow" ? showWholeCityLabel() : followMeLabel();
  }

  /** Returns true when the overlay is open afterwards. */
  open(): boolean {
    if (this.opened) return true;
    this.opener = this.els.doc.activeElement;
    // Un-hide FIRST: the full map needs a nonzero canvas size to mount.
    this.els.overlay.hidden = false;
    if (!this.els.onOpen()) {
      this.els.overlay.hidden = true;
      this.restoreFocus();
      return false;
    }
    this.opened = true;
    // onOpen has already opened the map on the player.
    this.mode = "follow";
    this.showLabel();
    this.els.canvas.focus();
    return true;
  }

  close(): void {
    if (!this.opened) return;
    this.opened = false;
    this.els.onClose();
    this.els.overlay.hidden = true;
    this.restoreFocus();
  }

  /** Returns true when the key was consumed. */
  handleKey(
    code: string,
    event: { preventDefault(): void; shiftKey?: boolean },
  ): boolean {
    if (!this.opened) {
      if (code !== "KeyM") return false;
      event.preventDefault();
      this.open();
      return true;
    }
    if (code === "Escape") {
      event.preventDefault();
      this.close();
      return true;
    }
    if (code === "KeyF") {
      event.preventDefault();
      this.toggleMode();
      return true;
    }
    if (code === "Tab") return this.trapTab(event);
    return false;
  }

  dispose(): void {
    this.els.openButton.removeEventListener("click", this.openListener);
    this.els.closeButton.removeEventListener("click", this.closeListener);
    this.els.wholeButton.removeEventListener("click", this.wholeListener);
  }

  private trapTab(event: {
    preventDefault(): void;
    shiftKey?: boolean;
  }): boolean {
    const active = this.els.doc.activeElement;
    const inside = this.els.overlay.contains(active);
    const last = this.els.lastControl ?? this.els.closeButton;
    if (event.shiftKey) {
      if (!inside || active === this.els.canvas) {
        event.preventDefault();
        last.focus();
        return true;
      }
      return false;
    }
    if (!inside || active === last) {
      event.preventDefault();
      this.els.canvas.focus();
      return true;
    }
    return false;
  }

  private restoreFocus(): void {
    const o = this.opener as Partial<Focusable> | null;
    if (o && typeof o.focus === "function") o.focus();
    else this.els.openButton.focus();
    this.opener = null;
    // When the opener was the page body, focus() does nothing and the hidden
    // overlay would keep focus until the browser's next frame. Let go now.
    const active = this.els.doc.activeElement as { blur?: () => void } | null;
    if (this.els.overlay.contains(active) && typeof active?.blur === "function") {
      active.blur();
    }
  }
}
