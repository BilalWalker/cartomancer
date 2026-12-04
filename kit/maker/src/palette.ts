// The one place of colours of the Map_Maker: a dark editor of neutral
// greys (no tint), filled grey buttons, light text and one blue accent kept
// for what is active or pressed, as 3D editors look; amber for hints, red
// for Problems.
// The map canvas keeps a light ground, so the colours drawn on it (blue
// selection, red and amber marks) are dark enough for that ground; the text
// colours of the dark page have bright twins (`redText`, `amberText`). A
// test checks that every value is a hex colour and that every pair in
// `textPairs` and `linePairs` has enough contrast.

export const palette = {
  // Page and panels: the gaps between areas, fields, bars and panels, the
  // area round the map, panel headers, buttons.
  page: "#1f1f1f",
  field: "#1d1d1d",
  panel: "#2b2b2b",
  viewport: "#393939",
  panelHeader: "#3d3d3d",
  widget: "#545454",
  widgetHover: "#656565",
  ink: "#e6e6e6",
  inkSoft: "#a8a8a8",
  disabledText: "#939393",
  outline: "#8c8c8c",
  // The accent: the active Tool and pressed buttons; the focus ring.
  accent: "#4772b3",
  onAccent: "#ffffff",
  focus: "#80a8e2",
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
  outsideMap: "#393939",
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
  { name: "white on accent button", foreground: palette.onAccent, background: palette.accent },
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
