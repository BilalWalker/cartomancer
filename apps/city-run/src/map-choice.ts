// Which map the page shows. Pure: reads the query text it is given.
import { PLANS } from "./maps/index.js";

export interface MapChoice {
  id: string;
  name: string;
}

/** The first map of City Run: the island town on its bent grid. */
export const TOWN: MapChoice = { id: "town", name: "Island town" };

/** Every map the chooser offers, in its order. */
export const MAP_CHOICES: readonly MapChoice[] = [TOWN, ...PLANS.map((plan) => ({ id: plan.id, name: plan.name }))];

/** The map shown when the address names none. */
export const DEFAULT_MAP_ID: string = TOWN.id;

/** The map id from a `?map=<id>` query, or the default when it has none or an unknown one. */
export function mapFromQuery(search: string): string {
  const match = /(?:^|[?&])map=([a-z0-9-]{1,40})(?:&|$)/.exec(search);
  const id = match?.[1];
  return id !== undefined && MAP_CHOICES.some((choice) => choice.id === id) ? id : DEFAULT_MAP_ID;
}

/** The query text that shows map `id` and keeps every other part of `search`. */
export function searchWithMap(search: string, id: string): string {
  const kept = search
    .replace(/^\?/, "")
    .split("&")
    .filter((part) => part !== "" && !part.startsWith("map="));
  return `?${[...kept, `map=${id}`].join("&")}`;
}
