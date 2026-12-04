// The voice of Room Finder: a calm, slightly dry front desk. Every sentence
// the page says to the visitor lives here, as pure functions (no clock, no
// DOM), so the tone can be changed in one file. Each line gives the fact
// first, then what to do, and keeps a room name or the engine's plain reason
// whole. The engine's guidance sentence is never passed through this file,
// and no function here takes a guidance value.
import type { NoWayReason, Turn } from "@kit/index.js";

/**
 * The unit written after each distance, also given to the engine. The layout
 * is written in metres (one world unit is one metre), so the label is "m".
 * Commit 430cf3f had changed it to "units" while the first layout had no
 * metre scale (early look finding F8); that reason no longer holds.
 */
export const DISTANCE_UNIT_LABEL = "m";

export type ChooserKind = "start" | "destination";

const MAP_LOAD_FALLBACK = "The floor map could not be loaded.";

// Page.

export function pageTitle(): string {
  return "Room Finder: clinic floor guide";
}

export function oneFloorLine(): string {
  return "This guide covers one floor of the clinic. Other floors are not on it.";
}

export function cannotLocateLine(): string {
  return "A browser cannot tell where you are indoors, so you say where you are.";
}

/** What the dark red bar on the plan is; said with the two facts above. */
export function closedPassageLine(): string {
  return "The dark red bar on the plan is a closed passage. Routes go round it.";
}

/** The clinic is not a real place; said so that nobody looks for it. */
export function inventedLine(): string {
  return "The clinic is invented; no such building exists. Room Finder is built on the Cartomancer kit.";
}

/** The text of the link back to the landing page of the kit. */
export function homeLinkLabel(): string {
  return "Cartomancer";
}

/** The title of the closed details element that holds the facts above. */
export function aboutSummary(): string {
  return "About this guide";
}

// Example routes.

/** The name of the short list of ready routes under the heading. */
export function exampleRoutesLabel(): string {
  return "Try a route:";
}

/** The text of one example link; `round` adds that it avoids the closed passage. */
export function exampleRouteText(from: string, to: string, round: boolean): string {
  return round ? `${from} to ${to}, round the closed passage` : `${from} to ${to}`;
}

// Choosing.

export function chooserLabel(which: ChooserKind): string {
  return which === "start" ? "I am at" : "I want to go to";
}

export function chooserHelp(which: ChooserKind): string {
  return which === "start"
    ? "Type to narrow the list, then pick the room you are standing in or next to."
    : "Type to narrow the list, then pick the room you are looking for.";
}

/** The accessible name of the list of Rooms of a Chooser. */
export function chooserListLabel(which: ChooserKind): string {
  return which === "start" ? "Rooms to start from" : "Rooms to go to";
}

/** Said once under the Choosers: how the keyboard moves in a list. */
export function listKeysHelp(): string {
  return "In a list, the arrow keys move between rooms and Enter picks one. Tab leaves the list.";
}

export function noMatch(): string {
  return "No room matches that text. The earlier choice stands.";
}

export function matchCount(count: number): string {
  return count === 1 ? "1 room matches." : `${count} rooms match.`;
}

export function alreadyThere(name: string): string {
  return `You are already at ${name}. No walk needed.`;
}

/**
 * `message` is the engine's plain reason and is kept whole. The reason only
 * picks a short aside; every reason ends with what to do next.
 */
export function noWay(reason: NoWayReason, message: string): string {
  const aside =
    reason === "blocked-roads-cut-the-way"
      ? "A closed passage is in the way."
      : "The front desk sees no walkable way.";
  return `No route. ${aside} ${message} Pick another room.`;
}

export function startSetTo(name: string): string {
  return `Starting from ${name}.`;
}

export function destinationSetTo(name: string): string {
  return `Heading to ${name}.`;
}

/** A tap on bare floor was moved to the nearest corridor point; say where. */
export function startSnapped(x: number, y: number): string {
  return `Starting from the corridor point nearest your tap, at ${Math.round(x)}, ${Math.round(y)}.`;
}

export function destinationSnapped(x: number, y: number): string {
  return `Heading to the corridor point nearest your tap, at ${Math.round(x)}, ${Math.round(y)}.`;
}

/** The name used for a destination that is a tapped spot, not a Room. */
export function tappedSpotName(): string {
  return "the spot you tapped";
}

export function tapNotOnFloor(): string {
  return "That spot is not near a corridor. Tap closer to a corridor or pick a room.";
}

/** The engine refused the request; its message is kept whole. */
export function routeProblem(message: string): string {
  return `The route could not be set. ${message}`;
}

// Moving and arriving.

export function rerouteNotice(): string {
  return "You have left the route. A new one is ready from where you stand.";
}

export function arrived(name: string): string {
  return `${name} is here. You have arrived.`;
}

/**
 * The status line on arrival. The guidance block says the arrival itself, so
 * this line only says what can be done next and does not repeat it.
 */
export function arrivedNext(): string {
  return "The walk is done. Pick another room to go on from here.";
}

/** The button shown on arrival; it puts the focus in the "I want to go to" field. */
export function pickAnotherLabel(): string {
  return "Pick another room";
}

/** Written after the last Step once the visitor has arrived (text, not colour). */
export function stepDoneMark(): string {
  return "(done)";
}

/** Written after the Step the visitor is walking now (text, not colour). */
export function stepNowMark(): string {
  return "(now)";
}

/** Written after a Step the visitor has walked (text, not colour). */
export function stepWalkedMark(): string {
  return "(walked)";
}

// Walking the route by itself.

/** The button that walks the visitor along the route; `reduced` is for reduced motion. */
export function walkRouteLabel(walking: boolean, reduced: boolean): string {
  if (reduced) return "Walk to the next turn";
  return walking ? "Stop walking" : "Walk the route";
}

export function walkRouteHelp(reduced: boolean): string {
  return reduced
    ? "Each press takes you along the route to the next turn, without gliding."
    : "Takes you along the route at walking pace. Press again to stop.";
}

export function walkStarted(name: string): string {
  return `Walking the route to ${name}.`;
}

export function walkStopped(): string {
  return "Walking stopped. You stand where you are.";
}

export function walkNoRoute(): string {
  return "There is no route to walk. Pick a room to go to first.";
}

// Steps.

export function stepTurn(turn: Turn, distanceText: string): string {
  const then =
    turn === "left"
      ? "turn left"
      : turn === "right"
        ? "turn right"
        : turn === "turn-back"
          ? "turn around"
          : "keep straight on";
  return `Walk ${distanceText}, then ${then}.`;
}

/** Which side of the last stretch of the route a Room is on. */
export type ArrivalSide = "left" | "right" | "ahead";

/**
 * The arrival Step. `distanceText` is the last stretch of the walk ("11 m");
 * with it the Step starts with that walk, so the Step_List holds the whole
 * route. Without it (nothing left to walk) only the arrival is said.
 */
export function stepArrival(name: string, side: ArrivalSide, distanceText?: string): string {
  const where = side === "ahead" ? "is ahead" : `is on your ${side}`;
  const walk = distanceText === undefined ? "" : `Walk ${distanceText}. `;
  return `${walk}${name} ${where}. You are there.`;
}

// Distance line and Step_List announcement.

/** The distance left, written after the engine's own guidance sentence. */
export function distanceLeftLine(distance: number): string {
  return `${distance} ${DISTANCE_UNIT_LABEL} left to walk.`;
}

/** Said in the Live_Region when the Step_List is replaced by a new one. */
export function stepsReplaced(count: number): string {
  return count === 1
    ? "The step list was replaced and now has 1 step."
    : `The step list was replaced and now has ${count} steps.`;
}

// Position controls.

export type MoveDirection = "forward" | "back" | "left" | "right";

export function stepButtonLabel(direction: MoveDirection): string {
  return `Step ${direction}`;
}

export function positionControlLabel(): string {
  return "Your position: use the arrow keys here, or press a step button.";
}

export function moveHereLabel(): string {
  return "Move me here";
}

export function moveHereHelp(): string {
  return "When this is on, tapping the floor plan puts you at the tapped spot.";
}

/** Said under the step buttons: what "left" and "right" do. */
export function stepHelp(): string {
  return "Left and right take the side corridor. Where there is none, you turn on the spot.";
}

/** A left or right press found no side corridor: the visitor turned and did not move. */
export function turnedOnSpot(direction: "left" | "right"): string {
  return `No corridor on your ${direction} here. You turned on the spot and did not move.`;
}

/** A forward or back press found no corridor that way: nothing changed. */
export function cannotStep(direction: "forward" | "back"): string {
  return direction === "forward"
    ? "The corridor ends here. Step left or right, or step back."
    : "No corridor behind you here. Step forward, left or right.";
}

/** The engine refused a new position; its message is kept whole. */
export function moveProblem(message: string): string {
  return `You could not be moved. ${message}`;
}

// The view of the plan.

export function followLabel(): string {
  return "Stay with me";
}

export function wholeFloorLabel(): string {
  return "Whole floor";
}

export function followStarted(): string {
  return "The plan is zoomed in and stays with you. Drag the plan to stop that.";
}

export function wholeFloorShown(): string {
  return "The whole floor is in view.";
}

// Route link.

export function linkFieldLabel(): string {
  return "Link to this route";
}

export function copyLinkLabel(): string {
  return "Copy link";
}

export function routeLinkCopied(): string {
  return "Link copied. Open it on a phone to see the same route.";
}

export function copyByHand(): string {
  return "The link could not be copied. It is selected, so copy it by hand.";
}

export function routeLinkIncomplete(): string {
  return "The link does not name both a start and a destination. Pick them from the lists.";
}

export function unknownPlace(id: string): string {
  return `The link names "${id}", which is not on this floor. That part was ignored.`;
}

// Failures and notices.

export function pictureMissing(): string {
  return "The floor plan picture is missing. Corridors and routes still work.";
}

export function mapLoadError(message: string): string {
  const reason = message || MAP_LOAD_FALLBACK;
  return `The floor map did not open. ${reason} Reload the page to try again.`;
}

export function viewError(message: string): string {
  return `The floor view could not start. ${message} The room lists still work.`;
}

export function viewNotice(message: string): string {
  return `Front desk note: ${message}`;
}

// Help.

export function helpText(): string {
  return "Pick where you are and where you want to go, or tap a room. Arrow keys move you or, on the plan, pan it.";
}

// Room kinds and their legend.

const KIND_LABELS: Readonly<Record<string, string>> = {
  exam: "Exam room",
  service: "Service point",
  waiting: "Waiting area",
  office: "Staff office",
  facilities: "Facilities",
};

/**
 * The name of a Room kind, written after a Room in a Chooser and next to
 * its colour in the legend. Every label contains its kind id as a word
 * (ignoring letter case). An unknown kind is written as it is.
 */
export function kindLabel(kind: string): string {
  return KIND_LABELS[kind] ?? kind;
}

export function kindLegendTitle(): string {
  return "Room kinds";
}

/** The name of the closed passage in the legend, next to its colour. */
export function closedPassageLabel(): string {
  return "Closed passage";
}

/** The line under the plan while the mouse is over a Room. */
export function hoverLine(name: string, kind: string): string {
  return `${name} (${kind}). Click to pick it.`;
}

// Map, regions and clearing.

/** The accessible name of the floor plan canvas. */
export function mapName(): string {
  return "Clinic floor plan";
}

/** The short text alternative of the canvas; it points to the Step_List. */
export function mapAlternative(): string {
  return "A drawing of the clinic floor with your route on it. The same route is written out in the step list.";
}

export type Region = "choosers" | "steps" | "map";

/** The accessible names of the page regions. */
export function regionLabel(region: Region): string {
  return region === "choosers" ? "Choose rooms" : region === "steps" ? "Steps to follow" : "Floor plan";
}

export function clearRouteLabel(): string {
  return "Clear route";
}

export function routeCleared(): string {
  return "Route cleared. Pick a room to go to for a new one.";
}

/**
 * The fixed sentences above. The source scan in `tests/voice.test.ts` fails
 * when another `src` file contains one of them, and a second test checks that
 * each one really occurs in a voice line.
 */
export const VOICE_PHRASES: readonly string[] = [
  "Room Finder: clinic floor guide",
  "This guide covers one floor of the clinic.",
  "A browser cannot tell where you are indoors",
  "About this guide",
  "I want to go to",
  "Type to narrow the list, then pick the room you are standing in",
  "Type to narrow the list, then pick the room you are looking for.",
  "No room matches that text.",
  "Rooms to start from",
  "Rooms to go to",
  "In a list, the arrow keys move between rooms",
  "1 room matches.",
  " rooms match.",
  "No walk needed.",
  "Starting from the corridor point nearest your tap",
  "Heading to the corridor point nearest your tap",
  "That spot is not near a corridor.",
  "The route could not be set.",
  "A closed passage is in the way.",
  "The front desk sees no walkable way.",
  "Pick another room.",
  "A new one is ready from where you stand.",
  "You have arrived.",
  "The walk is done.",
  "Pick another room to go on from here.",
  "Walk the route",
  "Stop walking",
  "Walk to the next turn",
  "Takes you along the route at walking pace.",
  "to the next turn, without gliding.",
  "Walking the route to ",
  "Walking stopped.",
  "There is no route to walk.",
  "keep straight on",
  "turn around",
  "is on your left. You are there.",
  "is on your right. You are there.",
  "is ahead. You are there.",
  " left to walk.",
  "The step list was replaced and now has ",
  "Step forward",
  "Step back",
  "Step left",
  "Step right",
  "Your position: use the arrow keys here",
  "Move me here",
  "puts you at the tapped spot.",
  "You could not be moved.",
  "Left and right take the side corridor.",
  "You turned on the spot and did not move.",
  "The corridor ends here.",
  "No corridor behind you here.",
  "Stay with me",
  "Whole floor",
  "The plan is zoomed in and stays with you.",
  "The whole floor is in view.",
  "Link to this route",
  "Copy link",
  "Link copied.",
  "so copy it by hand.",
  "The link does not name both a start and a destination.",
  "which is not on this floor.",
  "The floor plan picture is missing.",
  "The floor map did not open.",
  "The floor map could not be loaded.",
  "The floor view could not start.",
  "The room lists still work.",
  "Front desk note:",
  "Pick where you are and where you want to go",
  "on the plan, pan it.",
  "Clinic floor plan",
  "Click to pick it.",
  "The same route is written out in the step list.",
  "Choose rooms",
  "Steps to follow",
  "Clear route",
  "Route cleared.",
  "Exam room",
  "Service point",
  "Waiting area",
  "Staff office",
  "Room kinds",
  "Closed passage",
  "The clinic is invented; no such building exists.",
  "Try a route:",
  ", round the closed passage",
  "The dark red bar on the plan is a closed passage.",
];
