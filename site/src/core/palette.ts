/**
 * The one file that holds every colour of the landing page.
 *
 * Night dispatch (docs/look.md): a blue-black page with layered surfaces,
 * each a step lighter and edged by a thin line, cool white text, and one
 * lime for the thing to press and for whatever is live. No other file in
 * `site/src` may hold a colour literal. Swap the values here to change the
 * look.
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
    background: "#080b10",
    text: "#eef2f6",
    button: "#c8f73a",
    buttonText: "#0b1202",
    focusRing: "#9cc2ff",
    /** The bar beside what is live (the Guidance_Line): the lime of the page. */
    thread: "#c8f73a",
    /** The ground of the Guidance_Line strip and of the outlined buttons: the second surface. */
    strip: "#161d27",
    /** The colour the Hero_Band gradient ends in, at the bottom of the first screen. */
    heroBand: "#080b10",
    /** The lightest colour of the map the Hero_Band can lie over (City Run's label ground). */
    lightestGround: "#fffaf0",
  },
  /** The page below the band. */
  page: {
    background: "#080b10",
    /** The first surface: cards, panels. */
    panel: "#0f141b",
    /** The second surface: what lies on a panel. */
    raised: "#161d27",
    text: "#eef2f6",
    textMuted: "#9aa7b5",
    button: "#c8f73a",
    buttonText: "#0b1202",
    errorText: "#ff9a8f",
    errorBackground: "#2c1715",
    focusRing: "#9cc2ff",
    /** A line that carries meaning: the edge of a button, of a field. */
    rule: "#6b7d92",
    /** The outline of a card under the pointer and the bar beside a live line. */
    thread: "#c8f73a",
    /** The lime of the page: the number of a Section, the mark of a card, the action line. */
    accent: "#c8f73a",
    /** Decoration only: the thin line round a surface and between the parts of the page. */
    hairline: "#2b3746",
    /** Decoration only: the brighter edge of a surface that lies on the map. */
    edge: "#40516a",
    /** The shadow under a surface, mixed with transparent in the style sheet. */
    shadow: "#000000",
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
  { text: palette.page.accent, background: palette.page.background },
  { text: palette.page.accent, background: palette.page.panel },
  { text: palette.page.accent, background: palette.band.background },
  { text: palette.page.text, background: palette.band.background },
  { text: palette.page.textMuted, background: palette.band.background },
  { text: palette.page.text, background: palette.page.raised },
  { text: palette.page.textMuted, background: palette.page.raised },
  { text: palette.page.accent, background: palette.page.raised },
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
  { line: palette.page.rule, background: palette.page.raised },
  { line: palette.band.text, background: palette.band.background },
];
