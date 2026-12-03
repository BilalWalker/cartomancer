// The Engine class: the one object an application talks to.

import { badInput, noMapLoaded } from "./errors.js";
import { computeGuidance } from "./guidance.js";
import { toSentence } from "./guidance-text.js";
import { parseMap } from "./map-loader.js";
import { Rerouter } from "./rerouter.js";
import { findRoute } from "./route-finder.js";
import { isNoUsableRoad, snapToRoad } from "./snapping.js";
import { advance, DEFAULT_SEARCH_WINDOW, offRouteDistance } from "./route-follower.js";
import type { AdvanceResult } from "./route-follower.js";
import type {
  Destination,
  EngineError,
  EngineMap,
  EngineOptions,
  Guidance,
  LoadResult,
  NoWayResult,
  Notice,
  PlaceData,
  Position,
  Route,
} from "./types.js";

export class Engine {
  private map: EngineMap | undefined;
  private notices: Notice[] = [];
  private widthsOf: { map: EngineMap; widths: Map<string, number> } | undefined;
  private route: Route | undefined;
  private remainingRoute: Route | undefined;
  private lastNoWay: NoWayResult | undefined;
  private progress = 0;
  private options: EngineOptions = {
    searchWindow: DEFAULT_SEARCH_WINDOW,
    rerouteMargin: 15,
    rerouteDelayMs: 1000,
    arrivalRadius: 10,
    turnCost: 0,
  };
  /** The last position fed to the engine; the start of any new route. */
  private lastPosition: Position | undefined;
  /** The destination last set, kept for guidance. */
  private destination: Destination | undefined;
  /** Decides when the player has left the route; reset with each new destination. */
  private rerouter: Rerouter | undefined;
  /** 0 before any load, raised by 1 on every successful loadMap. */
  private mapVersion = 0;
  /** Routes replaced after the player left the route; reset with each destination. */
  private rerouteCount = 0;
  /** The road point the last new route was found from; forgotten with the rerouter. */
  private reroutedFrom: { x: number; y: number } | undefined;
  /** Set when a route was lost to a no-way answer after the player left it: the road point that search started from. */
  private routeLostFrom: { x: number; y: number } | undefined;

  /**
   * Optional tuning options, checked like `configure`. Options that are
   * not valid throw the `EngineError` that `configure` would return.
   */
  constructor(options?: Partial<EngineOptions>) {
    if (options !== undefined) {
      const error = this.configure(options);
      if (error) throw error;
    }
  }

  /** Load map file text. A failed load leaves the previous map in place. */
  loadMap(text: string): LoadResult {
    if (typeof (text as unknown) !== "string") {
      return { errors: [badInput("text", "must be the map file text")] };
    }
    const result = parseMap(text);
    if ("map" in result) {
      this.map = result.map;
      this.mapVersion += 1;
      this.notices = result.notices;
      this.route = undefined;
      this.remainingRoute = undefined;
      this.lastNoWay = undefined;
      this.progress = 0;
      this.lastPosition = undefined;
      this.rerouter = undefined;
      this.destination = undefined;
      this.rerouteCount = 0;
      this.routeLostFrom = undefined;
    }
    return result;
  }

  /** Every place with its name and category, for an application's search. */
  getPlaces(): PlaceData[] {
    return this.map ? this.map.places.map((place) => ({ ...place })) : [];
  }

  /** A copy of the loaded map for read access, or undefined before a map is loaded. */
  getMap(): EngineMap | undefined {
    return this.map ? structuredClone(this.map) : undefined;
  }

  /** The number of successful loads so far; 0 before any. Reads a counter, copies nothing. */
  getMapVersion(): number {
    return this.mapVersion;
  }

  /** A copy of the last position fed to the engine, or undefined before one is fed or after a map is loaded. */
  getPosition(): Position | undefined {
    return this.lastPosition ? { ...this.lastPosition } : undefined;
  }

  /** Roads left out of routing, each with its notices. */
  getBlockedRoads(): { roadId: string; notices: Notice[] }[] {
    if (!this.map) return [];
    return this.map.blockedRoads.map(({ roadId }) => ({
      roadId,
      notices: this.notices.filter((notice) => notice.roadId === roadId),
    }));
  }

  /**
   * Set the destination and find a route from the last known position.
   * Returns the route (with its length) or a No_Way_Result, which is also
   * kept for getLastNoWayResult. Bad input returns an error and changes nothing.
   */
  setDestination(destination: Destination): Route | NoWayResult | EngineError {
    if (!this.map) return noMapLoaded();
    const invalid = checkDestination(destination);
    if (invalid) return invalid;

    let found: Route | NoWayResult;
    if ("placeId" in destination && !this.map.places.some((place) => place.id === destination.placeId)) {
      found = {
        reason: "missing-place",
        message: `The map has no place with the id "${destination.placeId}", so there is no route to it.`,
        placeId: destination.placeId,
      };
    } else if (!this.lastPosition) {
      return badInput("position", "is not known yet, so feed a position before setting a destination");
    } else {
      found = findRoute(this.map, this.lastPosition, destination, { turnCost: this.options.turnCost });
    }

    this.progress = 0;
    this.rerouter = undefined;
    this.rerouteCount = 0;
    this.routeLostFrom = undefined;
    this.destination = destination;
    if ("parts" in found) {
      this.route = found;
      this.remainingRoute = found;
      this.lastNoWay = undefined;
    } else {
      this.route = undefined;
      this.remainingRoute = undefined;
      this.lastNoWay = found;
    }
    return found;
  }

  /**
   * Feed the player's position. Keeps the follower progress and trims the
   * remaining route. Returns an error and changes nothing for bad input or
   * when no map is loaded.
   */
  feedPosition(position: Position, timestampMs: number): EngineError | undefined {
    if (!this.map) return noMapLoaded();
    const value = position as unknown as { x?: unknown; y?: unknown; headingDegrees?: unknown } | null;
    if (typeof value !== "object" || value === null) return badInput("position", "must be an object with x, y and headingDegrees");
    if (!isFiniteNumber(value.x)) return badInput("position.x");
    if (!isFiniteNumber(value.y)) return badInput("position.y");
    if (!isFiniteNumber(value.headingDegrees)) return badInput("position.headingDegrees");
    if (!isFiniteNumber(timestampMs)) return badInput("timestampMs");

    this.lastPosition = { x: value.x, y: value.y, headingDegrees: value.headingDegrees };
    if (this.route) {
      const result = this.follow(this.map, this.route, this.lastPosition);
      // A player who has not moved on along the route has the same remaining route: the object is
      // kept, so a view that asks for it on every frame can see that nothing changed and draw nothing.
      if (result.progress !== this.progress || this.remainingRoute === undefined) this.remainingRoute = result.remaining;
      this.progress = result.progress;
      this.rerouteIfLeft(this.map, this.lastPosition, timestampMs);
    } else if (this.routeLostFrom !== undefined) {
      this.lookAgainWhenMovedOn(this.map, this.lastPosition);
    }
    return undefined;
  }

  /**
   * Where the player is along the route. The follower looks only a short
   * range ahead of the progress, so that a route passing the same spot
   * twice is followed in order. A player who cuts across to a later part of
   * the route (over a hairpin, or through a block the route goes round) is
   * then beyond the margin of everything in that range while standing on
   * the route further on. The rerouter measures against the whole route
   * left and sees nothing wrong, so the progress would stay behind for
   * good and the player could never arrive. When the range holds nothing
   * within the margin and the rest of the route does, the progress moves
   * on to that point.
   */
  private follow(map: EngineMap, route: Route, position: Position): AdvanceResult {
    const near = advance(route, this.progress, position, this.options.searchWindow);
    const widths = this.roadWidths(map);
    const beyondMargin = (result: AdvanceResult): boolean =>
      result.distance - (result.roadId === undefined ? 0 : (widths.get(result.roadId) ?? 0)) / 2 > this.options.rerouteMargin;
    if (!beyondMargin(near)) return near;
    const whole = advance(route, this.progress, position, Infinity);
    return beyondMargin(whole) ? near : whole;
  }

  /**
   * A route lost because no way was found from where the player had strayed
   * to (a road cut off from the destination, say) would stay lost for good:
   * nothing is followed, so nothing asks again. Once the road point nearest
   * the player has moved more than the margin from the one the last search
   * started from, the way is looked for again. Found, it is the route, as
   * after any other new route. Not found, the next search waits for the
   * player to move on again, and the no-way answer is left as it was.
   */
  private lookAgainWhenMovedOn(map: EngineMap, position: Position): void {
    if (this.routeLostFrom === undefined || this.destination === undefined) return;
    const snapped = snapToRoad(map, position);
    if (isNoUsableRoad(snapped)) return;
    const moved = Math.hypot(snapped.x - this.routeLostFrom.x, snapped.y - this.routeLostFrom.y);
    if (!(moved > this.options.rerouteMargin)) return;
    this.routeLostFrom = { x: snapped.x, y: snapped.y };
    const found = findRoute(map, position, this.destination, { turnCost: this.options.turnCost });
    if (!("parts" in found)) return;
    this.route = found;
    this.remainingRoute = found;
    this.lastNoWay = undefined;
    this.progress = 0;
    // The count rose when the route was lost; the route that comes back is the end of that same change.
    this.routeLostFrom = undefined;
    this.reroutedFrom = undefined;
    this.rerouter?.reset();
  }

  /** Ask the rerouter whether the player has left the route; if so, find a new route. */
  private rerouteIfLeft(map: EngineMap, position: Position, timestampMs: number): void {
    if (!this.remainingRoute || !this.destination) return;
    const widths = this.roadWidths(map);
    const rerouter = this.getRerouter();
    const decision = rerouter.update(
      this.remainingRoute,
      position,
      timestampMs,
      (roadId) => widths.get(roadId) ?? 0,
    );
    if (!decision.requestReroute) {
      this.rearmWhenMovedOn(map, rerouter, position);
      return;
    }
    const snapped = snapToRoad(map, position);
    this.reroutedFrom = isNoUsableRoad(snapped) ? undefined : { x: snapped.x, y: snapped.y };
    const found = findRoute(map, position, this.destination, { turnCost: this.options.turnCost });
    this.progress = 0;
    this.rerouteCount += 1;
    if ("parts" in found) {
      this.route = found;
      this.remainingRoute = found;
      this.lastNoWay = undefined;
    } else {
      this.route = undefined;
      this.remainingRoute = undefined;
      this.lastNoWay = found;
      // Where the search started: the way is looked for again once the player has moved on from here.
      this.routeLostFrom = isNoUsableRoad(snapped) ? { x: position.x, y: position.y } : { x: snapped.x, y: snapped.y };
    }
  }

  /**
   * After a new route the rerouter waits for the player to come back within
   * the margin of it. A player who was rerouted off the road (among the
   * buildings, say) and then reaches another road never does, and would keep
   * the new route for good. So once the road point nearest the player has
   * moved more than the margin from the one the new route was found from,
   * the stay is timed afresh: the player beyond the margin of this route for
   * the delay gets a route from where they are now. A player who stays put
   * off the road keeps the same nearest road point and gets no more routes.
   */
  private rearmWhenMovedOn(map: EngineMap, rerouter: Rerouter, position: Position): void {
    if (!rerouter.waitingForReturn || this.reroutedFrom === undefined) return;
    const snapped = snapToRoad(map, position);
    if (isNoUsableRoad(snapped)) return;
    const moved = Math.hypot(snapped.x - this.reroutedFrom.x, snapped.y - this.reroutedFrom.y);
    if (moved > this.options.rerouteMargin) rerouter.reset();
  }

  /** The width of every road of the map, by id; made once per map, not once per fed position. */
  private roadWidths(map: EngineMap): Map<string, number> {
    if (this.widthsOf?.map !== map) this.widthsOf = { map, widths: new Map(map.roads.map((road) => [road.id, road.width])) };
    return this.widthsOf.widths;
  }

  /** The rerouter for the current options; rebuilt when the options change. */
  private getRerouter(): Rerouter {
    if (
      !this.rerouter ||
      this.rerouter.margin !== this.options.rerouteMargin ||
      this.rerouter.delayMs !== this.options.rerouteDelayMs
    ) {
      this.reroutedFrom = undefined;
      this.rerouter = new Rerouter({
        margin: this.options.rerouteMargin,
        delayMs: this.options.rerouteDelayMs,
      });
    }
    return this.rerouter;
  }

  /**
   * Change the tuning options. Only the fields given change. Bad input
   * returns an error and changes nothing.
   */
  configure(options: Partial<EngineOptions>): EngineError | undefined {
    const value = options as unknown;
    if (typeof value !== "object" || value === null) return badInput("options", "must be an object");
    const given = value as Record<string, unknown>;
    for (const key of OPTION_KEYS) {
      const entry = given[key];
      if (entry !== undefined && !(isFiniteNumber(entry) && entry >= 0)) {
        return badInput(key, "must be a number that is zero or more");
      }
    }
    const label = given.distanceUnitLabel;
    if (label !== undefined && !isUnitLabel(label)) {
      return badInput("distanceUnitLabel", "must be text of 1 to 8 characters without control characters");
    }
    for (const key of OPTION_KEYS) {
      const entry = given[key];
      if (entry !== undefined) this.options[key] = entry as number;
    }
    if (label !== undefined) this.options.distanceUnitLabel = label as string;
    return undefined;
  }

  /** Forget the destination, the route and any No_Way_Result. */
  clearDestination(): void {
    this.route = undefined;
    this.remainingRoute = undefined;
    this.lastNoWay = undefined;
    this.progress = 0;
    this.rerouter = undefined;
    this.destination = undefined;
    this.rerouteCount = 0;
    this.routeLostFrom = undefined;
  }

  /**
   * How many times the route was replaced because the player left it, since
   * the last setDestination or clearDestination (0 right after either).
   */
  getRerouteCount(): number {
    return this.rerouteCount;
  }

  /** Guidance data for the remaining route; inactive when there is no route. */
  getGuidance(): Guidance {
    const position = this.lastPosition;
    const map = this.map;
    if (!map || !position || !this.remainingRoute) return { active: false };
    const widths = new Map(map.roads.map((road) => [road.id, road.width]));
    const widthOf = (roadId: string): number => widths.get(roadId) ?? 0;
    const off =
      this.remainingRoute.parts.length === 0
        ? 0
        : offRouteDistance(this.remainingRoute, position, widthOf);
    return computeGuidance(
      this.remainingRoute,
      position,
      this.destination,
      off,
      this.options.rerouteMargin,
      this.options.arrivalRadius,
    );
  }

  /** The guidance in plain words. */
  getGuidanceSentence(): string {
    let placeName: string | undefined;
    if (this.map && this.destination && "placeId" in this.destination) {
      const id = this.destination.placeId;
      placeName = this.map.places.find((place) => place.id === id)?.name;
    }
    return toSentence(this.getGuidance(), this.lastNoWay, placeName, this.options.distanceUnitLabel);
  }

  /** The whole route found for the current destination. */
  getRoute(): Route | undefined {
    return this.route;
  }

  /** The part of the route not yet travelled. */
  getRemainingRoute(): Route | undefined {
    return this.remainingRoute;
  }

  /** The reason the last destination could not be reached, if any. */
  getLastNoWayResult(): NoWayResult | undefined {
    return this.lastNoWay;
  }
}

const OPTION_KEYS = ["searchWindow", "rerouteMargin", "rerouteDelayMs", "arrivalRadius", "turnCost"] as const;

function isUnitLabel(value: unknown): value is string {
  if (typeof value !== "string") return false;
  const length = Array.from(value).length;
  return length >= 1 && length <= 8 && !/\p{Cc}/u.test(value);
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function checkDestination(destination: Destination): EngineError | undefined {
  const value = destination as unknown;
  if (typeof value !== "object" || value === null) return badInput("destination", "must be a place id or a point");
  if ("placeId" in value) {
    return typeof value.placeId === "string" ? undefined : badInput("placeId", "must be text");
  }
  if ("point" in value) {
    const point = value.point as { x?: unknown; y?: unknown } | null;
    const ok =
      typeof point === "object" &&
      point !== null &&
      typeof point.x === "number" &&
      Number.isFinite(point.x) &&
      typeof point.y === "number" &&
      Number.isFinite(point.y);
    return ok ? undefined : badInput("point");
  }
  return badInput("destination", "must be a place id or a point");
}
