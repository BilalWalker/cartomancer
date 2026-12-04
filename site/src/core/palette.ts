/**
 * The one file that holds every colour of the landing page.
 *
 * The same neutral greys as the map maker: a near-black band over the live
 * map, a dark grey page with panels a step lighter, light text, and one
 * blue for the buttons. No other file in `site/src` may hold a colour
 * literal. Swap the values here to change the look.
 */

/** Two colours, as hex values, that are drawn one on the other. */
export interface ColorPair {
  text: string;
  background: string;
}

export interface LinePair {
  line: string;
  background: string;
}

export const palette = {
  /** The dark header band above the live map, and the colours drawn on it. */
  band: {
    background: "#1f1f1f",
    text: "#f0f0f0",
    button: "#4772b3",
    buttonText: "#ffffff",
    focusRing: "#80a8e2",
    /** The bar beside what is live (the Guidance_Line), a light step of the route colour. */
    thread: "#80a8e2",
    /** The ground of the Guidance_Line strip and of the outlined buttons. */
    strip: "#2e2e2e",
    /** The colour the Hero_Band gradient ends in, at the bottom of the first screen. */
    heroBand: "#1f1f1f",
    /** The lightest colour of the map the Hero_Band can lie over (City Run's label ground). */
    lightestGround: "#fffaf0",
  },
  /** The page below the band. */
  page: {
    background: "#232323",
    panel: "#2e2e2e",
    text: "#e6e6e6",
    textMuted: "#ababab",
    button: "#4772b3",
    buttonText: "#ffffff",
    errorText: "#f2877c",
    errorBackground: "#3a2624",
    focusRing: "#80a8e2",
    rule: "#8c8c8c",
    /** The outline of a card under the pointer and the bar beside a live line. */
    thread: "#80a8e2",
  },
} as const;

/** The header band colour. */
export const headerBand: string = palette.band.background;

/**
 * The lowest opacity of the Hero_Band colour under any text. The gradient is
 * transparent above the text and has reached this opacity where the text starts.
 */
export const HERO_BAND_MIN_OPACITY = 0.85;

/** Text colours drawn over the Hero_Band (headline, sentence, Guidance_Line). */
export const heroBandTextColors: readonly string[] = [palette.band.text];

function channels(hex: string): [number, number, number] {
  return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number];
}

/** The colour of `top` at `opacity` (0 to 1) drawn over `bottom`, as a hex value. */
export function blend(top: string, opacity: number, bottom: string): string {
  const a = channels(top);
  const b = channels(bottom);
  return (
    "#" +
    a
      .map((c, i) => Math.round(c * opacity + (b[i] ?? 0) * (1 - opacity)))
      .map((c) => c.toString(16).padStart(2, "0"))
      .join("")
  );
}

/** The Hero_Band colour where the text starts, over the lightest map colour. */
export const heroBandWorstCase: string = blend(
  palette.band.heroBand,
  HERO_BAND_MIN_OPACITY,
  palette.band.lightestGround,
);

/** Every text and background pair that must keep a contrast of 4.5 to 1. */
export const textPairs: readonly ColorPair[] = [
  { text: palette.band.text, background: palette.band.background },
  { text: palette.band.text, background: heroBandWorstCase },
  { text: palette.band.buttonText, background: palette.band.button },
  { text: palette.band.text, background: palette.band.strip },
  { text: palette.page.text, background: palette.page.background },
  { text: palette.page.text, background: palette.page.panel },
  { text: palette.page.textMuted, background: palette.page.background },
  { text: palette.page.textMuted, background: palette.page.panel },
  { text: palette.page.buttonText, background: palette.page.button },
  { text: palette.page.errorText, background: palette.page.errorBackground },
];

/** Every line and background pair that must keep a contrast of 3 to 1. */
export const linePairs: readonly LinePair[] = [
  { line: palette.band.focusRing, background: palette.band.background },
  { line: palette.band.button, background: palette.band.background },
  { line: palette.page.focusRing, background: palette.page.background },
  { line: palette.page.focusRing, background: palette.page.panel },
  { line: palette.page.button, background: palette.page.background },
  { line: palette.page.rule, background: palette.page.background },
  { line: palette.page.rule, background: palette.page.panel },
  { line: palette.band.thread, background: palette.band.strip },
  { line: palette.band.text, background: palette.band.strip },
  { line: palette.page.thread, background: palette.page.background },
  { line: palette.page.thread, background: palette.page.panel },
];
