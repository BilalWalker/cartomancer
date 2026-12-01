// The Engine options Room Finder sets, in metres (one world unit is one metre).
// The kit's defaults (arrival radius 10, reroute margin 15) are made for a
// large world; on a 60 by 45 m floor they would end a route 10 m early and
// accept a 15 m detour as "on the route". Old values: arrival radius 10,
// reroute margin 15 (the kit defaults, used unchanged before).
import type { EngineOptions } from "@kit/index.js";
import { DISTANCE_UNIT_LABEL } from "./voice.js";

/** The route counts as finished when this much of it is left, in metres. */
export const ARRIVAL_RADIUS_M = 2;

/**
 * How far from the route edge the visitor may be before it counts as left,
 * in metres. A visitor placed at a Room's centre stands up to 3 m from the
 * corridor edge (rooms are at most 6 m deep, corridors 2 m wide), and that
 * must not count as having left the route.
 */
export const REROUTE_MARGIN_M = 3;

export const ENGINE_OPTIONS: Partial<EngineOptions> = {
  distanceUnitLabel: DISTANCE_UNIT_LABEL,
  arrivalRadius: ARRIVAL_RADIUS_M,
  rerouteMargin: REROUTE_MARGIN_M,
};
