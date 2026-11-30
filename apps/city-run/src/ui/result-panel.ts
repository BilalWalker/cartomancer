// The result panel: shows time, distance and score after a run and moves
// focus to the "Next run" button. Structural elements, no clock, no global
// listeners.
import type { RunResult } from "../run/run-state.js";
import { formatDistance, formatTime } from "../format.js";
import { resultDistance, resultScore, resultTime, resultTitle } from "../voice.js";
import { ELEMENT_IDS } from "./ids.js";

export interface TextLike {
  textContent: string | null;
}

export interface PanelEl {
  hidden: boolean;
}

export interface ButtonLike {
  focus(): void;
  addEventListener(type: "click", listener: () => void): void;
  removeEventListener(type: "click", listener: () => void): void;
}

export interface ResultPanelElements {
  root: PanelEl;
  title: TextLike;
  time: TextLike;
  distance: TextLike;
  score: TextLike;
  nextButton: ButtonLike;
}

type Found = Partial<PanelEl & TextLike & ButtonLike>;

/** Resolve the panel elements by id; throws a plain Error naming a missing id. */
export function resultPanelElementsFrom(doc: {
  getElementById(id: string): unknown;
}): ResultPanelElements {
  const need = <T>(id: string): T => {
    const found = doc.getElementById(id) as Found | null;
    if (!found) throw new Error(`The page is missing the element "${id}".`);
    return found as T;
  };
  return {
    root: need<PanelEl>(ELEMENT_IDS.result),
    title: need<TextLike>(ELEMENT_IDS.resultTitle),
    time: need<TextLike>(ELEMENT_IDS.resultTime),
    distance: need<TextLike>(ELEMENT_IDS.resultDistance),
    score: need<TextLike>(ELEMENT_IDS.resultScore),
    nextButton: need<ButtonLike>(ELEMENT_IDS.nextRun),
  };
}

/**
 * `onNext` fires at most once per `show()`. The page calls `hide()` after a
 * successful next run. `handleKey` is for the case where focus is elsewhere;
 * the page calls it only when the button is not the active element (a
 * focused native button already activates on Enter).
 */
export class ResultPanel {
  private readonly els: ResultPanelElements;
  private readonly onNext: () => void;
  private visible = false;
  private armed = false;
  private readonly clickListener = (): void => this.trigger();

  constructor(elements: ResultPanelElements, onNext: () => void) {
    this.els = elements;
    this.onNext = onNext;
    this.els.nextButton.addEventListener("click", this.clickListener);
  }

  show(result: RunResult, destinationName?: string): void {
    this.els.title.textContent = resultTitle(destinationName);
    this.els.time.textContent = resultTime(formatTime(result.elapsedMs));
    this.els.distance.textContent = resultDistance(formatDistance(result.distanceUnits));
    this.els.score.textContent = resultScore(result.score);
    this.els.root.hidden = false;
    this.visible = true;
    this.armed = true;
    this.els.nextButton.focus();
  }

  hide(): void {
    this.els.root.hidden = true;
    this.visible = false;
    this.armed = false;
  }

  isVisible(): boolean {
    return this.visible;
  }

  /**
   * Arm the visible panel again after a failed next run: texts stay, the
   * panel stays visible and the Next button gets the focus back. Does
   * nothing when the panel is hidden.
   */
  rearm(): void {
    if (!this.visible) return;
    this.armed = true;
    this.els.nextButton.focus();
  }

  /** Returns true when the key was Enter and the panel is visible. */
  handleKey(code: string): boolean {
    if (!this.visible || code !== "Enter") return false;
    this.trigger();
    return true;
  }

  dispose(): void {
    this.els.nextButton.removeEventListener("click", this.clickListener);
  }

  private trigger(): void {
    if (!this.visible || !this.armed) return;
    this.armed = false;
    this.onNext();
  }
}
