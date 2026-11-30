// The guidance block: the engine's guidance sentence and the distance left in
// one piece of text. The sentence comes straight from the engine and is never
// changed here. The block is the page's #guidance landmark (aria-live polite),
// so a change of text is announced politely; the text is written only when it
// differs, so a frame that changes nothing announces nothing.
import { distanceLeftLine } from "./voice.js";

export interface GuidanceNode {
  textContent: string | null;
}

export interface GuidanceSource {
  getGuidanceSentence(): string;
  getDistanceLeft(): number | undefined;
}

export interface GuidanceDisplay {
  /** Read the Game and show the text; returns true when the text changed. */
  refresh(): boolean;
}

export function wireGuidance(options: { game: GuidanceSource; container: GuidanceNode }): GuidanceDisplay {
  const { game, container } = options;
  let shown: string | undefined;
  return {
    refresh() {
      const sentence = game.getGuidanceSentence();
      const left = game.getDistanceLeft();
      const text = left === undefined ? sentence : `${sentence}. ${distanceLeftLine(Math.round(left))}`;
      if (text === shown) return false;
      shown = text;
      container.textContent = text;
      return true;
    },
  };
}
