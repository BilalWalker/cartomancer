// The one place of colours of the Map_Maker: a dark editor in the ink of
// the landing page (a slate with a little blue in it, see docs/look.md),
// filled slate buttons, bone text and one amber accent kept for what is
// active or pressed; amber text for hints, red for Problems.
// The map canvas keeps a light ground, so the colours drawn on it (blue
// selection, red and amber marks) are dark enough for that ground; the text
// colours of the dark page have bright twins (`redText`, `amberText`). A
// test checks that every value is a hex colour and that every pair in
// `textPairs` and `linePairs` has enough contrast.

export const palette = {
  // Page and panels: the gaps between areas, fields, bars and panels, the
  // area round the map, panel headers, buttons.
  page: "#12181c",
  field: "#0e1418",
  panel: "#1b242a",
  viewport: "#243038",
  panelHeader: "#222d34",
  widget: "#34424b",
  widgetHover: "#415059",
  ink: "#efe9dc",
  inkSoft: "#a9b2b5",
  disabledText: "#8d9aa0",
  outline: "#74828a",
  // The accent: the active Tool and pressed buttons; the focus ring.
  accent: "#f2b655",
  onAccent: "#1a1408",
  focus: "#8fb6ee",
  // Hints.
  amber: "#8a4b00",
  onAmber: "#ffffff",
  amberText: "#f0b65a",
  // Problems.
  red: "#a02a20",
  onRed: "#ffffff",
  redText: "#f2877c",
  // Selection.
  blue: "#0b4fb3",
  // Canvas overlays, on the light map ground.
  canvasGround: "#f1ecdc",
  /** The canvas outside the map's frame: the grey round the map. */
  outsideMap: "#243038",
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
  { name: "ink on panel header", foreground: palette.ink, background: palette.panelHeader },
  { name: "ink in a field", foreground: palette.ink, background: palette.field },
  { name: "ink on a button", foreground: palette.ink, background: palette.widget },
  { name: "ink on a button under the pointer", foreground: palette.ink, background: palette.widgetHover },
  { name: "ink round the map", foreground: palette.ink, background: palette.viewport },
  { name: "soft ink on page", foreground: palette.inkSoft, background: palette.page },
  { name: "soft ink on panel", foreground: palette.inkSoft, background: palette.panel },
  { name: "disabled text on panel", foreground: palette.disabledText, background: palette.panel },
  { name: "disabled text on page", foreground: palette.disabledText, background: palette.page },
  { name: "dark text on accent button", foreground: palette.onAccent, background: palette.accent },
  { name: "amber hint on page", foreground: palette.amberText, background: palette.page },
  { name: "amber hint on panel", foreground: palette.amberText, background: palette.panel },
  { name: "red problem on page", foreground: palette.redText, background: palette.page },
  { name: "red problem on panel", foreground: palette.redText, background: palette.panel },
  { name: "white on red number", foreground: palette.onRed, background: palette.red },
  { name: "red number on white mark", foreground: palette.red, background: palette.onRed },
  { name: "white on amber number", foreground: palette.onAmber, background: palette.amber },
];

/** Control outlines and canvas marks against what they sit on: at least 3 to 1. */
export const linePairs: readonly ColourPair[] = [
  { name: "outline on page", foreground: palette.outline, background: palette.page },
  { name: "outline on panel", foreground: palette.outline, background: palette.panel },
  { name: "focus ring on page", foreground: palette.focus, background: palette.page },
  { name: "focus ring on panel", foreground: palette.focus, background: palette.panel },
  { name: "work area border on canvas", foreground: palette.workBorder, background: palette.canvasGround },
  { name: "work area border on the grey round the map", foreground: palette.canvasGround, background: palette.outsideMap },
  { name: "snap marker on canvas", foreground: palette.snapMarker, background: palette.canvasGround },
  { name: "node handle on canvas", foreground: palette.nodeHandle, background: palette.canvasGround },
  { name: "road being drawn on canvas", foreground: palette.drawing, background: palette.canvasGround },
  { name: "selection on canvas", foreground: palette.blue, background: palette.canvasGround },
  { name: "red mark on canvas", foreground: palette.red, background: palette.canvasGround },
  { name: "amber mark on canvas", foreground: palette.amber, background: palette.canvasGround },
];
