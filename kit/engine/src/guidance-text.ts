import type { Guidance, NoWayResult } from "./types";

/**
 * Plain words for the guidance data. A pure function of its arguments.
 * Every sentence starts with a capital letter.
 * `placeName` is the name of the destination when it is a place; it is
 * added to the arrival sentence. `distanceUnitLabel`, when given, is
 * written after each distance, separated by one space ("Turn right in
 * 92 m"); without it the distance stands alone. A straight-on turn has no
 * sentence because it is never reported as a next turn.
 */
export function toSentence(
  guidance: Guidance,
  noWayResult?: NoWayResult,
  placeName?: string,
  distanceUnitLabel?: string,
): string {
  const unit = distanceUnitLabel === undefined ? "" : ` ${distanceUnitLabel}`;
  if (!guidance.active) {
    if (noWayResult !== undefined) {
      return `There is no route. ${noWayResult.message}`;
    }
    return "There is no route.";
  }
  if (guidance.arrived === true) {
    return placeName === undefined
      ? "You have arrived."
      : `You have arrived: ${placeName}.`;
  }
  if (guidance.nextTurn !== undefined) {
    const distance = Math.round(guidance.distanceToTurnWorldUnits ?? 0);
    const words = guidance.nextTurn === "turn-back" ? "Turn back" : `Turn ${guidance.nextTurn}`;
    return `${words} in ${distance}${unit}`;
  }
  if (guidance.distanceLeftWorldUnits !== undefined) {
    return `Go straight on for ${Math.round(guidance.distanceLeftWorldUnits)}${unit}`;
  }
  return "There is no route.";
}
