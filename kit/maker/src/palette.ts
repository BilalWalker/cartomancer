// The one place of colours of the Map_Maker: warm paper, slate ink, teal for
// the active Tool and main buttons, amber for hints, red for Problems and
// blue for the selection. A test checks that every value is a hex colour and
// that every pair in `textPairs` and `linePairs` has enough contrast.

export const palette = {
  // Page and panels.
  page: "#f6f2e7",
  panel: "#ece6d6",
  ink: "#23303a",
  inkSoft: "#3d5566",
  disabledText: "#55636e",
  outline: "#5a6b78",
  // Tools and main buttons.
  teal: "#1f6f6b",
  onTeal: "#ffffff",
  // Hints.
  amber: "#8a4b00",
  onAmber: "#ffffff",
  // Problems.
  red: "#a02a20",
  onRed: "#ffffff",
  // Selection.
  blue: "#0b4fb3",
  // Canvas overlays.
  canvasGround: "#f1ecdc",
  gridDot: "#a89f88",
  workBorder: "#5a6b78",
  snapMarker: "#1f6f6b",
  nodeHandle: "#3d5566",
  drawing: "#1f6f6b",
} as const;

export type PaletteKey = keyof typeof palette;

export interface ColourPair {
  name: string;
  foreground: string;
  background: string;
}

/** Text on its background: at least 4.5 to 1. */
export const textPairs: readonly ColourPair[] = [
  { name: "ink on page", foreground: palette.ink, background: palette.page },
  { name: "ink on panel", foreground: palette.ink, background: palette.panel },
  { name: "soft ink on page", foreground: palette.inkSoft, background: palette.page },
  { name: "soft ink on panel", foreground: palette.inkSoft, background: palette.panel },
  { name: "disabled text on panel", foreground: palette.disabledText, background: palette.panel },
  { name: "disabled text on page", foreground: palette.disabledText, background: palette.page },
  { name: "white on teal button", foreground: palette.onTeal, background: palette.teal },
  { name: "teal text on page", foreground: palette.teal, background: palette.page },
  { name: "amber hint on page", foreground: palette.amber, background: palette.page },
  { name: "amber hint on panel", foreground: palette.amber, background: palette.panel },
  { name: "red problem on page", foreground: palette.red, background: palette.page },
  { name: "red problem on panel", foreground: palette.red, background: palette.panel },
  { name: "white on red number", foreground: palette.onRed, background: palette.red },
  { name: "red number on white mark", foreground: palette.red, background: palette.onRed },
  { name: "white on amber number", foreground: palette.onAmber, background: palette.amber },
  { name: "blue selection text on page", foreground: palette.blue, background: palette.page },
];

/** Control outlines and canvas marks against what they sit on: at least 3 to 1. */
export const linePairs: readonly ColourPair[] = [
  { name: "outline on page", foreground: palette.outline, background: palette.page },
  { name: "outline on panel", foreground: palette.outline, background: palette.panel },
  { name: "work area border on canvas", foreground: palette.workBorder, background: palette.canvasGround },
  { name: "snap marker on canvas", foreground: palette.snapMarker, background: palette.canvasGround },
  { name: "node handle on canvas", foreground: palette.nodeHandle, background: palette.canvasGround },
  { name: "road being drawn on canvas", foreground: palette.drawing, background: palette.canvasGround },
  { name: "selection on canvas", foreground: palette.blue, background: palette.canvasGround },
  { name: "red mark on canvas", foreground: palette.red, background: palette.canvasGround },
  { name: "amber mark on canvas", foreground: palette.amber, background: palette.canvasGround },
];
