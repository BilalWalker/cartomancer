/**
 * The one file that holds every colour of the landing page.
 *
 * Same colour family as City Run and Room Finder: dark teal band, warm
 * paper page, blue route. No other file in `site/src` may hold a colour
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
    background: "#10262c",
    text: "#f6f3ea",
    button: "#e3b98f",
    buttonText: "#10262c",
    focusRing: "#e3b98f",
  },
  /** The page below the band. */
  page: {
    background: "#f6f3ea",
    panel: "#ffffff",
    text: "#1f2a2e",
    textMuted: "#44514f",
    button: "#1d5a6c",
    buttonText: "#ffffff",
    errorText: "#7a1d14",
    errorBackground: "#fbe9e5",
    focusRing: "#0b4fb3",
    rule: "#3b4a4f",
  },
} as const;

/** The header band colour. */
export const headerBand: string = palette.band.background;

/** Every text and background pair that must keep a contrast of 4.5 to 1. */
export const textPairs: readonly ColorPair[] = [
  { text: palette.band.text, background: palette.band.background },
  { text: palette.band.buttonText, background: palette.band.button },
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
];
