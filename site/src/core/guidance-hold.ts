/** How long a no-way or lake line stays, at least, unless a new destination is set first. */
export const HOLD_MS = 3000;

export interface GuidanceOutput {
  /** Writes the text into the visible Guidance_Line. */
  write(text: string): void;
  /** Offers the text to the polite live region (the throttle lives behind this call). */
  announce(text: string, nowMs: number): void;
}

export interface GuidanceController {
  /** The engine's guidance sentence changed. Shown at once unless a held line is showing. */
  setSentence(text: string, nowMs: number): void;
  /** A line that stays at least HOLD_MS, or until `release`. Used for no-way and lake lines. */
  showHeld(text: string, nowMs: number): void;
  /** A line that stays until the next sentence or held line replaces it. */
  showPlain(text: string, nowMs: number): void;
  /** A new destination was set: drop the held line and show the engine's sentence again. */
  release(nowMs: number): void;
  /** Once per frame: ends a held line when its time is over. */
  tick(nowMs: number): void;
  isHeld(): boolean;
}

/**
 * Owns the text of the Guidance_Line. A held line is not overwritten by the engine's
 * sentence for HOLD_MS, so a no-way answer stays readable while the vehicle keeps driving.
 * Time arrives as arguments; this module reads no clock.
 */
export function createGuidanceController(out: GuidanceOutput): GuidanceController {
  let latestSentence: string | undefined;
  let heldUntilMs: number | undefined;

  const show = (text: string, nowMs: number): void => {
    out.write(text);
    out.announce(text, nowMs);
  };
  const showLatest = (nowMs: number): void => {
    if (latestSentence !== undefined) show(latestSentence, nowMs);
  };

  return {
    setSentence(text, nowMs) {
      latestSentence = text;
      if (heldUntilMs === undefined) show(text, nowMs);
    },
    showHeld(text, nowMs) {
      heldUntilMs = nowMs + HOLD_MS;
      show(text, nowMs);
    },
    showPlain(text, nowMs) {
      heldUntilMs = undefined;
      latestSentence = text;
      show(text, nowMs);
    },
    release(nowMs) {
      if (heldUntilMs === undefined) return;
      heldUntilMs = undefined;
      showLatest(nowMs);
    },
    tick(nowMs) {
      if (heldUntilMs === undefined || nowMs < heldUntilMs) return;
      heldUntilMs = undefined;
      showLatest(nowMs);
    },
    isHeld: () => heldUntilMs !== undefined,
  };
}
