// The Route_Link: a flat `#from=<id>&to=<id>` fragment holding two place ids.
// Pure code: no clock, no DOM. Parsing never throws.
import { routeLinkIncomplete } from "../voice.js";

export type RouteLinkPair = { from: string; to: string };
export type RouteLinkError = { error: string };

export function buildRouteLink(origin: string, fromPlaceId: string, toPlaceId: string): string {
  return `${origin}#from=${encodeURIComponent(fromPlaceId)}&to=${encodeURIComponent(toPlaceId)}`;
}

/** Parses a fragment such as `#from=a&to=b` (the leading `#` is optional). */
export function parseRouteLink(fragment: string): RouteLinkPair | RouteLinkError {
  const body = fragment.startsWith("#") ? fragment.slice(1) : fragment;
  const params = new URLSearchParams(body);
  const from = params.get("from");
  const to = params.get("to");
  if (from === null || to === null || from === "" || to === "") {
    return { error: routeLinkIncomplete() };
  }
  return { from, to };
}
