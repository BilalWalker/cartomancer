const VIEW_NAMES = {
  minimap: "Minimap",
  flat: "Flat map",
  tilted: "Tilted map",
} as const;

const VIEW_SENTENCES = {
  minimap: "A small map that turns with the vehicle, so ahead is always up.",
  flat: "The whole town from above, where you drag to pan, scroll to zoom and click a place to go there.",
  tilted: "The same town tilted, with buildings raised as blocks.",
} as const;

const CARD_NAMES = {
  cityRun: "City Run",
  roomFinder: "Room Finder",
  maker: "Map maker",
} as const;

const CARD_SENTENCES = {
  cityRun: "Drive five maps with the keyboard, from an island town to a city of 5,700 buildings, with a timer and a minimap.",
  roomFinder: "An indoor guide for one floor of a clinic: search a room and read the way in plain words.",
  maker: "Draw streets, places and ground, design buildings of your own, try a route in 3D and save one map file.",
} as const;

const CARD_ALTS = {
  cityRun: "Driving through Kingsmere: a dense city of raised buildings with lit walls and windows, the route line, a round minimap and the next turn.",
  roomFinder: "A clinic floor plan with a route line from the entrance to a named room.",
  maker: "The map maker in its dark editor look: a tool rail, two streets lined with buildings, and the building designer showing a stepped tower.",
} as const;

const MAP_NAMES = {
  town: "Island town",
  harbour: "Harbour city",
  twin: "Twin Shores",
  country: "Highmoor valley",
  kingsmere: "Kingsmere",
} as const;

const MAP_SENTENCES = {
  town: "A bent grid of named streets on an island, with a pier, parks and two small isles.",
  harbour: "A dense centre, suburbs with pitched roofs, a coast highway, a marina and a causeway island.",
  twin: "Two shores joined by a long raised bridge, with a four-leaf interchange where one highway passes over another.",
  country: "A river valley with villages, hills, woods, a lake and trails between them.",
  kingsmere: "A full city of 5,700 buildings from the generators: grid quarters at their own angles, a round district, every block cut into lots.",
} as const;

const MAP_ALTS = {
  town: "The island town seen from above at a tilt: a grid of streets with coloured buildings, a beach round it and the sea.",
  harbour: "Harbour city seen from above at a tilt: a large island with a crowded centre, a ring highway and small islands.",
  twin: "Twin Shores seen from above at a tilt: two islands with a bridge between them and a round interchange.",
  country: "Highmoor valley seen from above at a tilt: green land with a winding river, a lake, hills and small villages.",
  kingsmere: "Kingsmere seen from straight above: a close web of streets, a round district, a park, and thousands of small buildings with their shadows.",
} as const;

const BOX_NAMES = {
  engine: "The engine",
  views: "Three views",
  maker: "The map maker",
  generators: "Generators",
  agent: "A folder for your agent",
} as const;

const BOX_SENTENCES = {
  engine: "Loads a map file, finds the quickest way, follows the player, finds a new way when they leave it and says what to do next in plain words.",
  views: "A minimap, a full map and a tilted view with lit buildings, raised bridges and street names, on a plain canvas; buildings on the graphics card.",
  maker: "Curved roads, buildings in five styles, a designer for buildings with tiers and spires, ground shapes, landmarks, street names, and undo for every step.",
  generators: "Smooth streets from a few points, junctions found for you, flyovers, whole districts as grids or rings, and buildings on every lot of every block.",
  agent: "Steering files, hooks and a spec template, so an agent that opens the kit already knows the map file and the engine.",
} as const;

export type ViewKey = keyof typeof VIEW_NAMES;
export type CardKey = keyof typeof CARD_NAMES;
export type MapKey = keyof typeof MAP_NAMES;
export type BoxKey = keyof typeof BOX_NAMES;

export interface PageVoice {
  heroHeadline(): string;
  heroSentence(): string;
  heroCanvasLabel(): string;
  noDestination(): string;
  nowhereToDrive(): string;
  missingDestination(label: string): string;
  streetOpen(): string;
  streetClosed(placeName: string): string;
  blockRoadHeading(): string;
  blockRoadIntro(): string;
  playButtonLabel(): string;
  roomButtonLabel(): string;
  drawButtonLabel(): string;
  closeButtonLabel(placeName: string): string;
  openButtonLabel(placeName: string): string;
  threeViewsHeading(): string;
  threeViewName(view: ViewKey): string;
  threeViewSentence(view: ViewKey): string;
  threeViewNoWay(): string;
  cardName(card: CardKey): string;
  cardSentence(card: CardKey): string;
  cardAlt(card: CardKey): string;
  mapsHeading(): string;
  mapName(map: MapKey): string;
  mapSentence(map: MapKey): string;
  mapAlt(map: MapKey): string;
  mapAction(): string;
  cardsHeading(): string;
  boxHeading(): string;
  boxName(item: BoxKey): string;
  boxSentence(item: BoxKey): string;
  footerCredits(): string;
  repoLinkText(): string;
  skipLinkLabel(): string;
  heroPlayLabel(): string;
  siteName(): string;
  navLabel(): string;
  navMaps(): string;
  navCards(): string;
  navBox(): string;
  zoomInLabel(): string;
  zoomOutLabel(): string;
  zoomInSymbol(): string;
  zoomOutSymbol(): string;
  zoomHint(): string;
  touchHint(): string;
  clickHint(): string;
}

export const pageVoice: PageVoice = {
  heroHeadline: () => "Maps that know the way",
  heroSentence: () =>
    "A starter kit for browser maps: draw roads and places, then get a minimap and a route that updates when you leave it.",
  heroCanvasLabel: () =>
    "A tilted map of a small town with a vehicle driving a route. With a mouse, drag to pan and click a place to go there. With a finger, one finger scrolls the page, two fingers move the map and a pinch zooms. To zoom, hold Ctrl and scroll, press plus or minus, or use the two zoom buttons. Arrow keys move the map, and the right and left square brackets with Enter pick a place.",
  noDestination: () => "No place can be reached from here, so the vehicle stays where it is.",
  nowhereToDrive: () => "This map has fewer than two places, so there is nowhere to drive.",
  missingDestination: (label) => "Could not open " + label + ". The page it links to is not here.",
  streetOpen: () => "The street is open again.",
  streetClosed: (placeName) => "The street by " + placeName + " is closed. The route now goes round it.",
  blockRoadHeading: () => "Block the road",
  blockRoadIntro: () =>
    "Close one street and watch the route go another way, on the map above and in all three views below.",
  playButtonLabel: () => "Play City Run",
  roomButtonLabel: () => "Find a room",
  drawButtonLabel: () => "Draw your own map",
  closeButtonLabel: (placeName) => "Close the street by " + placeName,
  openButtonLabel: (placeName) => "Open the street by " + placeName,
  threeViewsHeading: () => "One map, three views",
  threeViewName: (view) => VIEW_NAMES[view],
  threeViewSentence: (view) => VIEW_SENTENCES[view],
  threeViewNoWay: () => "No way was found to that place, so no route is drawn.",
  cardName: (card) => CARD_NAMES[card],
  cardSentence: (card) => CARD_SENTENCES[card],
  cardAlt: (card) => CARD_ALTS[card],
  mapsHeading: () => "Five maps, one engine",
  mapName: (map) => MAP_NAMES[map],
  mapSentence: (map) => MAP_SENTENCES[map],
  mapAlt: (map) => MAP_ALTS[map],
  mapAction: () => "Drive this map",
  cardsHeading: () => "Three things built on the kit",
  boxHeading: () => "What is in the box",
  boxName: (item) => BOX_NAMES[item],
  boxSentence: (item) => BOX_SENTENCES[item],
  footerCredits: () =>
    "Original maps and art, no real-world map data, no server and no account. Free to copy and change.",
  repoLinkText: () => "The Cartomancer repository",
  skipLinkLabel: () => "Skip to the street closure",
  heroPlayLabel: () => "Start the moving map",
  siteName: () => "Cartomancer",
  navLabel: () => "Sections of this page",
  navMaps: () => "Maps",
  navCards: () => "Built on the kit",
  navBox: () => "In the box",
  zoomInLabel: () => "Zoom in",
  zoomOutLabel: () => "Zoom out",
  zoomInSymbol: () => "+",
  zoomOutSymbol: () => "−",
  zoomHint: () => "Hold Ctrl and scroll to zoom the map.",
  touchHint: () => "Use two fingers to move the map, pinch to zoom.",
  clickHint: () => "Click a place on the map to send the vehicle there.",
};
