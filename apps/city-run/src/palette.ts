/**
 * The one file that holds every colour of City Run.
 *
 * `colors` and `lineStyles` use the kit's map style keys; the map builder
 * copies them into the map file. `hud` holds the page colours; they are set
 * as CSS custom properties at start. Swap the values here to change the look.
 */

export interface PaletteLineStyle {
  width: number;
  dash?: number[];
}

export interface Palette {
  colors: Record<string, string>;
  lineStyles: Record<string, PaletteLineStyle>;
  hud: Record<string, string>;
  /** Colours of the town's ground shapes (src/town-ground.ts). */
  ground: Record<string, string>;
}

/** A HUD text colour and the HUD background it is drawn on (keys of `hud`). */
export interface HudPair {
  text: string;
  background: string;
}

export const palette: Palette = {
  colors: {
    "road.main": "#fbf7ec",
    "road.side": "#e9e2cf",
    "road.footpath": "#d6cbb0",
    "road.corridor": "#dcd3e6",
    roadOutline: "#7c7566",
    // The map's ground is the sea; the land is drawn on it as ground shapes.
    ground: "#86bbd3",
    "blockedArea.mountain": "#9b9484",
    "blockedArea.water": "#8fc1d6",
    "blockedArea.wall": "#6d6a66",
    blockedRoad: "#b3261e",
    prop: "#9fb58a",
    raisedBlockTop: "#e3b98f",
    raisedBlockSide: "#b98a63",
    raisedBlockWindow: "#5e3d2a",
    raisedBlockRoofRim: "#f6e3cc",
    raisedBlockShadow: "#2b1d1459",
    routeLine: "#0b4fb3",
    routeLineOutline: "#06285c",
    playerMarker: "#d1360f",
    destinationMarker: "#7a1fa2",
    placeLabelText: "#1f2a2e",
    placeLabelBackground: "#fffaf0",
    rim: "#3b4a4f",
    northMark: "#10303a",
  },
  lineStyles: {
    "road.main": { width: 1 },
    "road.side": { width: 1 },
    "road.footpath": { width: 1, dash: [6, 4] },
    "road.corridor": { width: 1 },
    roadOutline: { width: 2 },
    blockedRoad: { width: 2, dash: [8, 5] },
    blockedAreaOutline: { width: 1.5 },
    propOutline: { width: 1 },
    routeLine: { width: 6 },
    routeLineOutline: { width: 2 },
    rim: { width: 3 },
  },
  hud: {
    // Night dispatch (docs/look.md). Text on a surface.
    text: "#eef2f6",
    textMuted: "#9aa7b5",
    // The first surface: the plates that lie on the map and on the page.
    panel: "#0f141b",
    // The second surface: a plain button, the map chooser.
    raised: "#161d27",
    // The third surface: a button held down, the driving buttons.
    button: "#1f2935",
    buttonText: "#eef2f6",
    // A line that carries meaning: the edge of a button.
    line: "#6b7d92",
    errorText: "#ff9a8f",
    errorBackground: "#2c1715",
    focusRing: "#9cc2ff",
    // The page round the view: blue-black.
    page: "#080b10",
    pageText: "#eef2f6",
    // Quiet text on the page colour.
    pageMuted: "#9aa7b5",
    // The bar that marks what is live.
    thread: "#c8f73a",
    // Decoration only: the line between the parts of a panel.
    hairline: "#2b3746",
    // Decoration only: the edge of a surface that lies on the map.
    edge: "#40516a",
    // The veil over the view behind the result card (the page colour, see-through).
    dim: "#080b10b3",
    // The shadow under a surface that lies on the map, and the glow of the solid button.
    shadow: "#0000008c",
    glow: "#c8f73a66",
    // Lime: the one thing to press next, and the text drawn on it.
    accent: "#c8f73a",
    accentText: "#0b1202",
  },
  ground: {
    sea: "#86bbd3",
    shallows: "#a9d4e3",
    sand: "#ecdcb0",
    grass: "#d3e2c1",
    grassAlt: "#cbdcb8",
    grassEdge: "#b7cba2",
    paved: "#e7e0cf",
    sidewalk: "#d8d0bd",
    park: "#b9d3a0",
    parkPath: "#e9dfc4",
    lot: "#8f9494",
    lotLine: "#f2f2ec",
    pier: "#a5825c",
    pierEdge: "#6f5438",
  },
};

/** Every HUD text and background pair that must keep a contrast of 4.5 to 1. */
export const hudPairs: readonly HudPair[] = [
  { text: "text", background: "panel" },
  { text: "textMuted", background: "panel" },
  { text: "text", background: "raised" },
  { text: "textMuted", background: "raised" },
  { text: "buttonText", background: "button" },
  { text: "errorText", background: "errorBackground" },
  { text: "accentText", background: "accent" },
  { text: "pageText", background: "page" },
  { text: "pageMuted", background: "page" },
  { text: "accent", background: "page" },
  { text: "accent", background: "panel" },
  { text: "thread", background: "panel" },
  { text: "thread", background: "page" },
];
