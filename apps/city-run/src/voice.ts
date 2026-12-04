// The voice of City Run: one dry, friendly dispatcher. Every sentence the
// game says to the player lives here, as pure functions (no clock, no DOM),
// so the tone can be changed in one file. The engine's guidance sentence is
// not touched: it stays plain. Each line says what happened and what to do,
// and keeps the underlying fact (a place name, an engine reason) verbatim.

/** The unit written after each distance, also given to the engine. */
export const DISTANCE_UNIT_LABEL = "m";

const MAP_LOAD_FALLBACK = "The city map could not be loaded.";

// Run and route lines.

export function runStart(destinationName: string): string {
  return `Dispatch here. Next stop: ${destinationName}. Off you go.`;
}

export function rerouteNotice(): string {
  return "Wrong turn, no drama. New route found. Keep going.";
}

/**
 * `engineMessage` is the engine's plain reason; it is kept whole. The lake
 * is named only when the cause is "lake"; otherwise the line stays neutral.
 */
export function noWay(cause: "lake" | "other", engineMessage: string): string {
  const aside = cause === "lake" ? "The lake disagrees." : "Dispatch cannot find a way.";
  return `No way through. ${aside} ${engineMessage} Pick another place on the map.`;
}

export function arrived(name: string): string {
  return `Dispatch here. ${name} reached. Well driven.`;
}

/** The words above the place name on the result card. */
export function resultKicker(): string {
  return "Arrived at";
}

/** The headline of the result card when the destination has no name. */
export function resultArrived(): string {
  return "Arrived";
}

/** The dry line under the place name on the result card. */
export function resultLine(): string {
  return "Right on time, give or take.";
}

/** The whole title in one sentence pair; the result card shows it in parts. */
export function resultTitle(name?: string): string {
  const where = name ? `${resultKicker()} ${name}` : resultArrived();
  return `${where}. ${resultLine()}`;
}

// Failures.

export function nextRunFailed(message: string): string {
  return `Dispatch has no other job for you right now. Try Next run again. ${message}`;
}

export function mapLoadError(engineMessage: string): string {
  const reason = engineMessage || MAP_LOAD_FALLBACK;
  return `Dispatch lost the city map. ${reason} Reload the page to try again.`;
}

/** The label of the full-map button that shows the whole city. */
export function showWholeCityLabel(): string {
  return "Show whole city";
}

/** The label of the same button while the whole city is shown. */
export function followMeLabel(): string {
  return "Follow me";
}

export function viewError(message: string): string {
  return `A view would not start. ${message} Reload the page if a view stays blank.`;
}

export function viewNotice(message: string): string {
  return `Dispatch notes: ${message}`;
}

export function startFailed(message: string): string {
  return `Dispatch cannot start your run. ${message} Reload the page to try again.`;
}

export function pickFailed(message: string): string {
  return `Dispatch cannot take you there. ${message} Pick another place on the map.`;
}

export function noStartPlace(): string {
  return "The start place is missing from this map.";
}

export function noReachablePlace(): string {
  return "No place can be reached from here.";
}

export function noSuchPlace(): string {
  return "That place is not on the map.";
}

// Page chrome.

/** The title row of the map dialog: what the dialog is for. */
export function mapTitle(): string {
  return "Pick a destination: click a place or any street";
}

/** The text of the link back to the landing page. */
export function homeLinkLabel(): string {
  return "Cartomancer";
}

/** The label of the list that chooses the map to drive. */
export function mapChoiceLabel(): string {
  return "Map";
}

// Help.

export function helpTitle(): string {
  return "How to play";
}

export function helpKeyboard(): string {
  return (
    "Steer with the arrow keys or W A S D. Space brakes. M opens the map. " +
    "Escape closes it. Enter starts the next run."
  );
}

export function helpTouch(): string {
  return (
    "Hold Left and Right to steer, Gas to speed up, Brake to slow down. " +
    "Tap Map to choose a destination."
  );
}

// Labels for the HUD and the result panel.

export function hudDestination(name: string): string {
  return `To: ${name}`;
}

/** What the HUD calls a destination the player marked on the map himself. */
export function markerName(): string {
  return "your marker";
}

export function hudDistanceLeft(distanceText: string): string {
  return `Distance left: ${distanceText}`;
}

export function hudTime(timeText: string): string {
  return `Time: ${timeText}`;
}

export function hudSpeed(speedText: string): string {
  return `Speed: ${speedText}`;
}

export function resultTime(timeText: string): string {
  return `Time: ${timeText}`;
}

export function resultDistance(distanceText: string): string {
  return `Distance: ${distanceText}`;
}

export function resultScore(score: number): string {
  return `Score: ${score}`;
}

/** The scale of the score, shown beside it. */
export function resultScoreScale(top: number): string {
  return `of ${top}`;
}

/**
 * The fixed sentences and labels above. The source scan in
 * `tests/voice.test.ts` fails when another `src` file contains one of them,
 * and a second test checks that each one really occurs in a voice line.
 */
export const VOICE_PHRASES: readonly string[] = [
  "Dispatch here.",
  "Off you go.",
  "Wrong turn, no drama.",
  "No way through.",
  "The lake disagrees.",
  "Dispatch cannot find a way.",
  "Pick another place on the map.",
  "Right on time, give or take.",
  "Dispatch has no other job for you right now.",
  "Dispatch lost the city map.",
  "The city map could not be loaded.",
  "Reload the page to try again.",
  "A view would not start.",
  "Dispatch notes:",
  "Dispatch cannot start your run.",
  "Dispatch cannot take you there.",
  "The start place is missing from this map.",
  "No place can be reached from here.",
  "That place is not on the map.",
  "Steer with the arrow keys",
  "Hold Left and Right to steer",
  "How to play",
  "Distance left: ",
  "Pick a destination: click a place or any street",
  "Show whole city",
  "Follow me",
];
