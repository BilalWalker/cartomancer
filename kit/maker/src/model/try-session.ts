// The Try_It session: keeps a start and a destination across edits of the
// Document. The Engine is given in; this file reads no clock, no DOM, no storage.

import { headingOfSegment } from "@kit/index.js";
import type { Engine, EngineError, EngineMap, NoWayResult, Route } from "@kit/index.js";
import * as voice from "../voice.js";

/** The part of the Engine the session uses. */
export type TryEngine = Pick<
  Engine,
  | "loadMap"
  | "getMap"
  | "getMapVersion"
  | "feedPosition"
  | "setDestination"
  | "clearDestination"
  | "getRoute"
  | "getLastNoWayResult"
  | "getGuidanceSentence"
  | "getRerouteCount"
>;

/** A Place by id, or a point as it is. */
export type Spot = { placeId: string } | { point: { x: number; y: number } };

export type LoadOutcome = { ok: true; notes: string[] } | { ok: false; message: string };

export type ChooseOutcome = { ok: true } | { ok: false; message: string };

export interface TrySnapshot {
  start: Spot | undefined;
  destination: Spot | undefined;
  route: Route | undefined;
  /** The Engine's own message when there is no way to the destination. */
  noWay: string | undefined;
  guidanceSentence: string;
  rerouteCount: number;
  mapVersion: number;
}

function isEngineError(result: Route | NoWayResult | EngineError): result is EngineError {
  return !("parts" in result) && !("reason" in result);
}

export class TrySession {
  private chosenStart: Spot | undefined;
  private destination: Spot | undefined;
  private current: Spot | undefined;
  private noWayMessage: string | undefined;

  constructor(private readonly engine: TryEngine) {}

  /**
   * Load new map text. On success the start and the destination are kept when
   * they still exist. A refused text changes nothing and gives the Engine's message.
   * `nowMs` is the frame time the page passes in.
   */
  load(text: string, nowMs = 0): LoadOutcome {
    const result = this.engine.loadMap(text);
    if ("errors" in result) {
      return { ok: false, message: result.errors[0]?.message ?? voice.tryItNoMap };
    }
    const notes: string[] = [];
    const map = this.engine.getMap();
    if (map === undefined) return { ok: true, notes };

    if (this.chosenStart !== undefined && !spotExists(map, this.chosenStart)) {
      this.chosenStart = undefined;
      notes.push(voice.tryNotes["start-deleted"]);
    }
    if (this.destination !== undefined && !spotExists(map, this.destination)) {
      this.destination = undefined;
      notes.push(voice.tryNotes["destination-deleted"]);
    }
    this.noWayMessage = undefined;
    this.current = this.chosenStart ?? defaultStart(map);
    this.feedAndRoute(map, nowMs);
    return { ok: true, notes };
  }

  setStart(spot: Spot, nowMs = 0): ChooseOutcome {
    const map = this.engine.getMap();
    if (map === undefined) return { ok: false, message: voice.tryItNoMap };
    const refused = refuse(map, spot);
    if (refused !== undefined) return { ok: false, message: refused };
    this.chosenStart = spot;
    this.current = spot;
    this.noWayMessage = undefined;
    this.feedAndRoute(map, nowMs);
    return { ok: true };
  }

  setDestination(spot: Spot, nowMs = 0): ChooseOutcome {
    const map = this.engine.getMap();
    if (map === undefined) return { ok: false, message: voice.tryItNoMap };
    const refused = refuse(map, spot);
    if (refused !== undefined) return { ok: false, message: refused };
    if (this.current === undefined) return { ok: false, message: voice.tryItDrawRoadFirst };
    this.destination = spot;
    this.noWayMessage = undefined;
    this.feedAndRoute(map, nowMs);
    return { ok: true };
  }

  snapshot(): TrySnapshot {
    return {
      start: this.current,
      destination: this.destination,
      route: this.engine.getRoute(),
      noWay: this.noWayMessage,
      guidanceSentence: this.engine.getGuidanceSentence(),
      rerouteCount: this.engine.getRerouteCount(),
      mapVersion: this.engine.getMapVersion(),
    };
  }

  /** Feeds the start to the Engine and finds the route to the destination, if both exist. */
  private feedAndRoute(map: EngineMap, nowMs: number): void {
    this.engine.clearDestination();
    this.noWayMessage = undefined;
    if (this.current === undefined) return;
    const at = positionOf(map, this.current);
    if (at === undefined) return;
    const fed = this.engine.feedPosition({ x: at.x, y: at.y, headingDegrees: 0 }, nowMs);
    if (fed !== undefined) {
      this.noWayMessage = fed.message;
      return;
    }
    if (this.destination === undefined) return;
    const found = this.engine.setDestination(this.destination);
    if (isEngineError(found)) this.noWayMessage = found.message;
    else if ("reason" in found) this.noWayMessage = found.message;
    else this.faceAlong(found, at, nowMs);
  }

  /** Turns the start to face the first stretch with length; no stretch keeps the heading. */
  private faceAlong(route: Route, at: { x: number; y: number }, nowMs: number): void {
    const first = route.parts.find((p) => p.end.x !== p.start.x || p.end.y !== p.start.y);
    if (first === undefined) return;
    const headingDegrees = headingOfSegment(first.start, first.end);
    this.engine.feedPosition({ x: at.x, y: at.y, headingDegrees }, nowMs);
  }
}

function spotExists(map: EngineMap, spot: Spot): boolean {
  return "point" in spot || map.places.some((p) => p.id === spot.placeId);
}

function refuse(map: EngineMap, spot: Spot): string | undefined {
  return spotExists(map, spot) ? undefined : voice.tryItNoPlace((spot as { placeId: string }).placeId);
}

function positionOf(map: EngineMap, spot: Spot): { x: number; y: number } | undefined {
  if ("point" in spot) return spot.point;
  const place = map.places.find((p) => p.id === spot.placeId);
  return place === undefined ? undefined : { x: place.x, y: place.y };
}

/** The first Place, else the middle of the first Road, else none. */
function defaultStart(map: EngineMap): Spot | undefined {
  const place = map.places[0];
  if (place !== undefined) return { placeId: place.id };
  for (const road of map.roads) {
    const a = map.nodes.find((n) => n.id === road.fromNodeId);
    const b = map.nodes.find((n) => n.id === road.toNodeId);
    if (a !== undefined && b !== undefined) return { point: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } };
  }
  return undefined;
}
