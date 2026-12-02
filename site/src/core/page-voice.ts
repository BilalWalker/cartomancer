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
} as const;

const CARD_SENTENCES = {
  cityRun: "A small town to drive around with the keyboard, with missions, a timer and a minimap.",
  roomFinder: "An indoor guide for one floor of a clinic: search a room and read the way in plain words.",
} as const;

const CARD_ALTS = {
  cityRun: "A tilted view of a small town with roads, raised buildings and a vehicle.",
  roomFinder: "A clinic floor plan with a route line from the entrance to a named room.",
} as const;

export type ViewKey = keyof typeof VIEW_NAMES;
export type CardKey = keyof typeof CARD_NAMES;

export interface PageVoice {
  heroHeadline(): string;
  heroSentence(): string;
  heroCanvasLabel(): string;
  noDestination(): string;
  nowhereToDrive(): string;
  missingDestination(label: string): string;
  streetOpen(): string;
  blockRoadHeading(): string;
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
  footerCredits(): string;
  skipLinkLabel(): string;
  heroPlayLabel(): string;
  siteName(): string;
}

export const pageVoice: PageVoice = {
  heroHeadline: () => "Maps that know the way",
  heroSentence: () =>
    "A starter kit for browser maps: draw roads and places, then get a minimap and a route that updates when you leave it.",
  heroCanvasLabel: () =>
    "A tilted map of a small town with a vehicle driving a route. Drag to pan, scroll to zoom, click a place to go there.",
  noDestination: () => "No place can be reached from here, so the vehicle stays where it is.",
  nowhereToDrive: () => "This map has fewer than two places, so there is nowhere to drive.",
  missingDestination: (label) => "Could not open " + label + ". The page it links to is not here.",
  streetOpen: () => "The street is open again.",
  blockRoadHeading: () => "Block the road",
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
  footerCredits: () =>
    "Original maps and art, no real-world map data, no server and no account. Free to copy and change.",
  skipLinkLabel: () => "Skip to the street closure",
  heroPlayLabel: () => "Start the moving map",
  siteName: () => "Cartomancer",
};
