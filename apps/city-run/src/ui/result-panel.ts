// The result panel: shows time, distance and score after a run and moves
// focus to the "Next run" button. Structural elements, no clock, no global
// listeners.
import type { RunResult } from "../run/run-state.js";
import { formatDistance, formatTime } from "../format.js";
import { TOP_SCORE } from "../run/score.js";
import {
  resultArrived,
  resultDistance,
  resultKicker,
  resultLine,
  resultScore,
  resultScoreScale,
  resultTime,
  resultTitle,
} from "../voice.js";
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
  /**
   * The parts of the card. With `kicker` and `line` the title element takes
   * the place name alone and the two other elements the words round it;
   * without them the title takes the whole sentence.
   */
  kicker?: TextLike;
  line?: TextLike;
  /** The scale beside the score ("of 1000"). */
  scale?: TextLike;
  /** The filled part of the score bar; its width is the score as a share of the top score. */
  barFill?: { style?: { setProperty(name: string, value: string): void } };
  /** The second button of the card: opens the map to pick a place. */
  mapButton?: Pick<ButtonLike, "addEventListener" | "removeEventListener">;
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
  // The parts of the card are taken when the page has them; a page without
  // them still gets the whole title in one element.
  const maybe = <T>(id: string): T | undefined => (doc.getElementById(id) as T | null) ?? undefined;
  const parts: Partial<ResultPanelElements> = {};
  const kicker = maybe<TextLike>(ELEMENT_IDS.resultKicker);
  const line = maybe<TextLike>(ELEMENT_IDS.resultLine);
  const scale = maybe<TextLike>(ELEMENT_IDS.resultScale);
  const barFill = maybe<NonNullable<ResultPanelElements["barFill"]>>(ELEMENT_IDS.resultBarFill);
  const mapButton = maybe<NonNullable<ResultPanelElements["mapButton"]>>(ELEMENT_IDS.resultMap);
  if (kicker !== undefined) parts.kicker = kicker;
  if (line !== undefined) parts.line = line;
  if (scale !== undefined) parts.scale = scale;
  if (barFill !== undefined) parts.barFill = barFill;
  if (mapButton !== undefined) parts.mapButton = mapButton;
  return {
    root: need<PanelEl>(ELEMENT_IDS.result),
    title: need<TextLike>(ELEMENT_IDS.resultTitle),
    time: need<TextLike>(ELEMENT_IDS.resultTime),
    distance: need<TextLike>(ELEMENT_IDS.resultDistance),
    score: need<TextLike>(ELEMENT_IDS.resultScore),
    nextButton: need<ButtonLike>(ELEMENT_IDS.nextRun),
    ...parts,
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
  private readonly mapListener = (): void => {
    if (this.visible) this.onMap?.();
  };
  private readonly onMap: (() => void) | undefined;

  /** `onMap` is called for each press of the map button while the card shows. */
  constructor(elements: ResultPanelElements, onNext: () => void, onMap?: () => void) {
    this.els = elements;
    this.onNext = onNext;
    this.onMap = onMap;
    this.els.nextButton.addEventListener("click", this.clickListener);
    this.els.mapButton?.addEventListener("click", this.mapListener);
  }

  show(result: RunResult, destinationName?: string): void {
    const { kicker, line } = this.els;
    if (kicker !== undefined && line !== undefined) {
      // In parts: the place name is the headline.
      kicker.textContent = destinationName ? resultKicker() : "";
      this.els.title.textContent = destinationName ? destinationName : resultArrived();
      line.textContent = resultLine();
    } else {
      this.els.title.textContent = resultTitle(destinationName);
    }
    if (this.els.scale !== undefined) this.els.scale.textContent = resultScoreScale(TOP_SCORE);
    const share = Math.max(0, Math.min(1, result.score / TOP_SCORE));
    // An element with no style (a plain stand-in) is left alone.
    this.els.barFill?.style?.setProperty("width", `${Math.round(share * 100)}%`);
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
    this.els.mapButton?.removeEventListener("click", this.mapListener);
  }

  private trigger(): void {
    if (!this.visible || !this.armed) return;
    this.armed = false;
    this.onNext();
  }
}
