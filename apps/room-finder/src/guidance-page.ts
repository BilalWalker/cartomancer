// The guidance block: the engine's guidance sentence and the distance left in
// one piece of text. The sentence comes straight from the engine and is never
// changed here. The block is the page's #guidance landmark (aria-live polite),
// so a change of text is announced politely; the text is written only when it
// differs, so a frame that changes nothing announces nothing.
import { arrived, distanceLeftLine, stepDoneMark, stepNowMark, stepWalkedMark } from "./voice.js";

export interface GuidanceNode {
  textContent: string | null;
}

/** One Step item of the Step_List. */
export interface StepItemNode {
  textContent: string | null;
  className: string;
  setAttribute?(name: string, value: string): void;
}

/** What a Step of the list is to the visitor now. */
type StepState = "ahead" | "now" | "walked" | "done";

/** The attribute that carries the state of a Step for the style sheet. */
export const STEP_STATE_ATTRIBUTE = "data-step";

/** The attribute that carries the words of the mark; the style sheet writes them after the Step. */
export const STEP_MARK_ATTRIBUTE = "data-step-mark";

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
  /** The Step the visitor is on (see `Game.getCurrentStepIndex`). */
  getCurrentStepIndex?(): number | undefined;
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
  /**
   * Two elements inside the container. When given, the next instruction is
   * written to `now` and the distance left to `left`, so the page can show
   * the first large and the second small; the text of the container as a
   * whole is the same sentence as without them.
   */
  parts?: { now: GuidanceNode; left: GuidanceNode };
}): GuidanceDisplay {
  const { game, container, stepList, onArrival, parts } = options;
  let shown: string | undefined;
  let wasArrived = false;
  // The Steps that carry a mark, with the text each had before it. A new
  // Step_List is made of new items, so an item not in the list is forgotten.
  let marked = new Map<StepItemNode, { original: string | null; state: StepState }>();

  function markOf(state: "now" | "walked"): string {
    return state === "now" ? stepNowMark() : stepWalkedMark();
  }

  /**
   * Mark each Step in words: walked, now, and on arrival the last one done.
   * The class is kept for the done Step alone; the other states are in
   * attributes. A Step is written only when its state changes.
   */
  function markSteps(arrivedNow: boolean): void {
    const items = stepList?.children;
    const count = items?.length ?? 0;
    const current = arrivedNow ? count : game.getCurrentStepIndex?.();
    const next = new Map<StepItemNode, { original: string | null; state: StepState }>();
    for (let index = 0; index < count; index += 1) {
      const item = items![index]!;
      const state: StepState =
        current === undefined
          ? "ahead"
          : arrivedNow && index === count - 1
            ? "done"
            : index < current
              ? "walked"
              : index === current
                ? "now"
                : "ahead";
      const before = marked.get(item);
      const original = before === undefined ? item.textContent : before.original;
      if (state !== "ahead") next.set(item, { original, state });
      if ((before?.state ?? "ahead") === state) continue;
      // The done mark is part of the text. The marks of a walked Step and
      // of the Step in use are given to the style sheet, which writes them
      // after the Step; the text of the Step itself stays as the Game made it.
      item.className = state === "done" ? STEP_DONE_CLASS : "";
      item.textContent = state === "done" ? `${original ?? ""} ${stepDoneMark()}` : original;
      item.setAttribute?.(STEP_STATE_ATTRIBUTE, state);
      item.setAttribute?.(STEP_MARK_ATTRIBUTE, state === "now" || state === "walked" ? markOf(state) : "");
      item.setAttribute?.("aria-current", state === "now" ? "step" : "false");
    }
    marked = next;
  }

  return {
    refresh() {
      const arrivalName = game.getArrivalName?.();
      markSteps(arrivalName !== undefined);
      if ((arrivalName !== undefined) !== wasArrived) {
        wasArrived = arrivalName !== undefined;
        onArrival?.(wasArrived);
      }
      const sentence = game.getGuidanceSentence();
      const left = game.getDistanceLeft();
      const now =
        arrivalName !== undefined ? arrived(arrivalName) : left === undefined ? sentence : `${sentence}.`;
      const rest = arrivalName !== undefined || left === undefined ? "" : ` ${distanceLeftLine(Math.round(left))}`;
      const text = now + rest;
      if (text === shown) return false;
      shown = text;
      if (parts === undefined) {
        container.textContent = text;
      } else {
        parts.now.textContent = now;
        parts.left.textContent = rest;
      }
      return true;
    },
  };
}
