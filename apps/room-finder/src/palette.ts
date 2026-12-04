/**
 * The one file that holds every colour of Room Finder.
 *
 * `colors` and `lineStyles` use the kit's map style keys; the map builder
 * copies them into the map file. `page` holds the page colours; they are set
 * as CSS custom properties at start. Swap the values here to change the look.
 * Light page, dark text; panels with an edge and a soft shadow.
 */

export interface PaletteLineStyle {
  width: number;
  dash?: number[];
}

export interface Palette {
  colors: Record<string, string>;
  lineStyles: Record<string, PaletteLineStyle>;
  page: Record<string, string>;
}

/** Two colours, as hex values, that are drawn one on the other. */
export interface ColorPair {
  text: string;
  background: string;
}

export interface LinePair {
  line: string;
  background: string;
}

export const palette: Palette = {
  colors: {
    "road.main": "#ffffff",
    "road.side": "#ffffff",
    "road.footpath": "#ffffff",
    "road.corridor": "#ffffff",
    roadOutline: "#5f6b73",
    ground: "#efece4",
    "blockedArea.mountain": "#b8b2a4",
    "blockedArea.water": "#b9d3dc",
    "blockedArea.wall": "#4d4d4d",
    blockedRoad: "#a8200f",
    prop: "#c9d2cc",
    raisedBlockTop: "#e4e0d5",
    raisedBlockSide: "#c4bfb0",
    routeLine: "#00695c",
    routeLineOutline: "#00332c",
    playerMarker: "#b00020",
    destinationMarker: "#6a3d00",
    placeLabelText: "#161616",
    placeLabelBackground: "#ffffff",
    rim: "#4d4d4d",
    northMark: "#161616",
  },
  lineStyles: {
    "road.main": { width: 4 },
    "road.side": { width: 4 },
    "road.footpath": { width: 4 },
    "road.corridor": { width: 4 },
    roadOutline: { width: 1.5 },
    blockedRoad: { width: 3, dash: [5, 4] },
    blockedAreaOutline: { width: 1.5 },
    propOutline: { width: 1 },
    routeLine: { width: 7 },
    routeLineOutline: { width: 1.5 },
    rim: { width: 2 },
  },
  page: {
    // The page colours are those of City Run (criterion 9.5): the same page,
    // surfaces, ink and accent. The colours of the plan above stay this
    // application's own.
    text: "#0d1912",
    textMuted: "#47564d",
    panel: "#ffffff",
    // What lies on a panel: a plain button.
    raised: "#eef1f6",
    buttonText: "#ffffff",
    // The thing to press, the links and the marks of a list.
    button: "#12752b",
    errorText: "#8a1c12",
    errorBackground: "#fdecea",
    focusRing: "#1d4ed8",
    page: "#f4f6f9",
    // The bar that marks what is live or chosen: the colour of the thing to
    // press. The route line on the plan keeps its own colour.
    thread: "#12752b",
    // A line with meaning: the edge of a plain button.
    line: "#5d6a7a",
    // Decoration only: the line round a panel and between list rows, the
    // shadow under a panel and the glow of the solid button.
    hairline: "#d2d9e2",
    shadow: "#10151c38",
    glow: "#12752b47",
    // The fill of the chosen row of a list.
    rowTint: "#e6f3ea",
  },
};

/** The five kinds of room; a place's category is one of these. */
export const ROOM_KINDS = ["exam", "service", "waiting", "office", "facilities"] as const;
export type RoomKind = (typeof ROOM_KINDS)[number];

/** The fill of a room outline in the floor plan picture, one per kind, all different. */
export const kindFills: Readonly<Record<RoomKind, string>> = {
  exam: "#d6e8f5",
  service: "#f5e1bd",
  waiting: "#d3ecca",
  office: "#e6d8f2",
  facilities: "#f5d2cf",
};

/** Text over every kind fill (4.5 to 1) and outline over every kind fill (3 to 1). */
export const kindPairs: {
  readonly text: readonly ColorPair[];
  readonly outline: readonly LinePair[];
} = {
  text: ROOM_KINDS.map((kind) => ({
    text: palette.colors.placeLabelText!,
    background: kindFills[kind],
  })),
  outline: ROOM_KINDS.map((kind) => ({
    line: palette.colors.rim!,
    background: kindFills[kind],
  })),
};

/** Every text and background pair that must keep a contrast of 4.5 to 1. */
export const textPairs: readonly ColorPair[] = [
  { text: palette.page.text!, background: palette.page.page! },
  { text: palette.page.text!, background: palette.page.panel! },
  { text: palette.page.textMuted!, background: palette.page.page! },
  { text: palette.page.textMuted!, background: palette.page.panel! },
  { text: palette.page.buttonText!, background: palette.page.button! },
  // A plain button: text on the second surface.
  { text: palette.page.text!, background: palette.page.raised! },
  { text: palette.page.errorText!, background: palette.page.errorBackground! },
  // A link and a mark: the button colour as text on the panel.
  { text: palette.page.button!, background: palette.page.panel! },
  // The chosen row of a list, and its tick.
  { text: palette.page.text!, background: palette.page.rowTint! },
  { text: palette.page.button!, background: palette.page.rowTint! },
  { text: palette.colors.placeLabelText!, background: palette.colors.placeLabelBackground! },
];

/** Every line and background pair that must keep a contrast of 3 to 1. */
export const linePairs: readonly LinePair[] = [
  { line: palette.page.focusRing!, background: palette.page.page! },
  { line: palette.page.focusRing!, background: palette.page.panel! },
  { line: palette.page.button!, background: palette.page.page! },
  { line: palette.page.button!, background: palette.page.panel! },
  { line: palette.page.thread!, background: palette.page.panel! },
  { line: palette.page.thread!, background: palette.page.page! },
  { line: palette.page.line!, background: palette.page.panel! },
  { line: palette.page.line!, background: palette.page.page! },
  { line: palette.page.line!, background: palette.page.raised! },
  { line: palette.page.thread!, background: palette.page.rowTint! },
  { line: palette.colors.routeLine!, background: palette.colors.ground! },
  { line: palette.colors.routeLine!, background: palette.colors["road.corridor"]! },
  { line: palette.colors.roadOutline!, background: palette.colors.ground! },
  { line: palette.colors.blockedRoad!, background: palette.colors.ground! },
  { line: palette.colors.blockedRoad!, background: palette.colors["road.corridor"]! },
  { line: palette.colors.playerMarker!, background: palette.colors.ground! },
  { line: palette.colors.destinationMarker!, background: palette.colors.ground! },
];
