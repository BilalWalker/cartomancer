// The guidance block: the engine's guidance sentence and the distance left in
// one piece of text. The sentence comes straight from the engine and is never
// changed here. The block is the page's #guidance landmark (aria-live polite),
// so a change of text is announced politely; the text is written only when it
// differs, so a frame that changes nothing announces nothing.
import { arrived, distanceLeftLine, stepDoneMark } from "./voice.js";

export interface GuidanceNode {
  textContent: string | null;
}

/** One Step item of the Step_List. */
export interface StepItemNode {
  textContent: string | null;
  className: string;
}

/** The Step_List: only its items are read here. */
export interface StepListNode {
  children: ArrayLike<StepItemNode>;
}

/** The class of the last Step once the visitor has arrived. */
export const STEP_DONE_CLASS = "step-done";

export interface GuidanceSource {
  getGuidanceSentence(): string;
  getDistanceLeft(): number | undefined;
  /** The name arrived at, or undefined while on the way. */
  getArrivalName?(): string | undefined;
}

export interface GuidanceDisplay {
  /** Read the Game and show the text; returns true when the text changed. */
  refresh(): boolean;
}

export function wireGuidance(options: {
  game: GuidanceSource;
  container: GuidanceNode;
  /** When given, the last Step is marked done on arrival. */
  stepList?: StepListNode;
  /** Called once when the visitor arrives (true) and once when that ends (false). */
  onArrival?: (arrived: boolean) => void;
}): GuidanceDisplay {
  const { game, container, stepList, onArrival } = options;
  let shown: string | undefined;
  let wasArrived = false;
  // The item marked done, with the text it had before the mark.
  let marked: { item: StepItemNode; original: string | null } | undefined;

  function unmark(): void {
    if (marked === undefined) return;
    marked.item.className = "";
    marked.item.textContent = marked.original;
    marked = undefined;
  }

  function markLastStep(arrivedNow: boolean): void {
    const items = stepList?.children;
    const last = items !== undefined && items.length > 0 ? items[items.length - 1] : undefined;
    if (!arrivedNow || last === undefined) return unmark();
    if (marked !== undefined && marked.item === last) return;
    unmark();
    marked = { item: last, original: last.textContent };
    last.className = STEP_DONE_CLASS;
    last.textContent = `${last.textContent ?? ""} ${stepDoneMark()}`;
  }

  return {
    refresh() {
      const arrivalName = game.getArrivalName?.();
      markLastStep(arrivalName !== undefined);
      if ((arrivalName !== undefined) !== wasArrived) {
        wasArrived = arrivalName !== undefined;
        onArrival?.(wasArrived);
      }
      const sentence = game.getGuidanceSentence();
      const left = game.getDistanceLeft();
      const text =
        arrivalName !== undefined
          ? arrived(arrivalName)
          : left === undefined
            ? sentence
            : `${sentence}. ${distanceLeftLine(Math.round(left))}`;
      if (text === shown) return false;
      shown = text;
      container.textContent = text;
      return true;
    },
  };
}
