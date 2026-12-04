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
    text: "#1f2a2e",
    textMuted: "#44514f",
    panel: "#f6f3ea",
    buttonText: "#ffffff",
    button: "#1d5a6c",
    errorText: "#7a1d14",
    errorBackground: "#fbe9e5",
    focusRing: "#4a90c8",
    page: "#2b3a3f",
    // The bar that marks what is live: the colour of the route line.
    thread: "#0b4fb3",
    // Decoration only: the line between the parts of a panel.
    hairline: "#d6d0c0",
    // The veil over the view behind the result card (the page colour, see-through).
    dim: "#2b3a3f8c",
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
  { text: "buttonText", background: "button" },
  { text: "errorText", background: "errorBackground" },
];
