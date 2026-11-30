// Game core: owns the Engine, the Rooms, and the visitor's two choices
// (where I am, where I go). Pure of DOM and clock: every call that moves the
// position takes `nowMs` from the caller (main.ts supplies it).
// Later tasks add position steps and the route link.
import { Engine, isNoUsableRoad, snapToRoad } from "@kit/index.js";
import type { FullMapSelection, PlaceData } from "@kit/index.js";

import { buildSteps } from "./steps/step-builder.js";
import type { Step } from "./steps/step-builder.js";
import {
  DISTANCE_UNIT_LABEL,
  alreadyThere,
  destinationSetTo,
  destinationSnapped,
  mapLoadError,
  noWay,
  routeProblem,
  startSetTo,
  startSnapped,
  tapNotOnFloor,
  tappedSpotName,
  unknownPlace,
} from "./voice.js";
import type { ChooserKind } from "./voice.js";
import { ENTRANCE_ID } from "./map/clinic-layout.js";

export type StartResult =
  | { ok: true; rooms: readonly PlaceData[] }
  | { ok: false; message: string };

export interface GameDeps {
  /** An engine without a map. Defaults to one that writes distances in metres. */
  engine?: Engine;
  /** The text of the bundled map file. */
  mapText: string;
}

/** What a choice did, for the page to show. */
export interface ChoiceOutcome {
  /** The plain line for the Live_Region. */
  message: string;
  /** The Steps now on show; empty when there is no route. */
  steps: readonly Step[];
  /** True when a route to the destination now exists. */
  routeFound: boolean;
}

/** The heading given to a position placed by a choice (facing right). */
const CHOSEN_HEADING_DEGREES = 0;

export class Game {
  private readonly engine: Engine;
  private readonly mapText: string;
  private rooms: readonly PlaceData[] = [];
  private started = false;
  private startRoomId: string | undefined;
  private destinationRoomId: string | undefined;
  /** A destination chosen by tapping bare floor, when no Room was chosen. */
  private destinationPoint: { x: number; y: number } | undefined;
  private steps: readonly Step[] = [];
  private lastUsedChooser: ChooserKind | undefined;

  constructor(deps: GameDeps) {
    this.engine = deps.engine ?? new Engine({ distanceUnitLabel: DISTANCE_UNIT_LABEL });
    this.mapText = deps.mapText;
  }

  /**
   * Load the map. On failure the first engine error is returned through
   * the voice, and nothing else is built: no Rooms are exposed.
   *
   * On success the visitor starts at the `entrance` Room (the default
   * Start_Spot): its position is fed to the engine at once, because the kit
   * view draws nothing until the engine has a position. The page shows the
   * same Room as the "I am at" choice (see `getStartRoomId`).
   */
  start(nowMs = 0): StartResult {
    this.rooms = [];
    this.started = false;
    this.startRoomId = undefined;
    this.destinationRoomId = undefined;
    this.destinationPoint = undefined;
    this.steps = [];
    this.lastUsedChooser = undefined;
    const result = this.engine.loadMap(this.mapText);
    if ("errors" in result) {
      return { ok: false, message: mapLoadError(result.errors[0]?.message ?? "") };
    }
    this.rooms = this.engine.getPlaces();
    this.started = true;
    const entrance = this.rooms.find((room) => room.id === ENTRANCE_ID);
    if (entrance !== undefined) {
      this.engine.feedPosition(
        { x: entrance.x, y: entrance.y, headingDegrees: CHOSEN_HEADING_DEGREES },
        nowMs,
      );
      this.startRoomId = entrance.id;
    }
    return { ok: true, rooms: this.rooms };
  }

  /** The Rooms in file order; empty until a load has succeeded. */
  getRooms(): readonly PlaceData[] {
    return this.rooms;
  }

  /** The engine, once the map has loaded; undefined after a failed load. */
  getEngine(): Engine | undefined {
    return this.started ? this.engine : undefined;
  }

  /** The Room the visitor is at, or undefined when they are at a tapped spot. */
  getStartRoomId(): string | undefined {
    return this.startRoomId;
  }

  /** The Room the visitor goes to, or undefined (none yet, or a tapped spot). */
  getDestinationRoomId(): string | undefined {
    return this.destinationRoomId;
  }

  /** The Steps now on show; empty when there is no route. */
  getSteps(): readonly Step[] {
    return this.steps;
  }

  /** The Chooser used last, or undefined before either was used. */
  getLastUsedChooser(): ChooserKind | undefined {
    return this.lastUsedChooser;
  }

  /** Mark a Chooser as the one a map tap applies to (for example on focus). */
  setLastUsedChooser(kind: ChooserKind): void {
    this.lastUsedChooser = kind;
  }

  /**
   * "I am at" a Room: set and feed the position there. The destination is
   * kept; when there is one, the route and Steps are made again from the new
   * spot so they never describe the old one.
   */
  chooseStart(roomId: string, nowMs: number): ChoiceOutcome {
    this.lastUsedChooser = "start";
    const room = this.findRoom(roomId);
    if (room === undefined) return this.refuse(unknownPlace(roomId));
    this.engine.feedPosition(
      { x: room.x, y: room.y, headingDegrees: CHOSEN_HEADING_DEGREES },
      nowMs,
    );
    this.startRoomId = room.id;
    return this.plan(startSetTo(room.name));
  }

  /** The destination Chooser picked a Room: set the destination, find the route, build the Steps. */
  chooseDestination(roomId: string): ChoiceOutcome {
    this.lastUsedChooser = "destination";
    const room = this.findRoom(roomId);
    if (room === undefined) return this.refuse(unknownPlace(roomId));
    this.destinationRoomId = room.id;
    this.destinationPoint = undefined;
    return this.plan(destinationSetTo(room.name));
  }

  /**
   * A Full_Map selection goes to the Chooser used last, or to the
   * destination when neither was used. A tapped spot is snapped to the
   * nearest corridor point, and the line says which point was used.
   */
  applySelection(selection: FullMapSelection, nowMs: number): ChoiceOutcome {
    const which: ChooserKind = this.lastUsedChooser ?? "destination";
    if (selection.kind === "place") {
      return which === "start"
        ? this.chooseStart(selection.placeId, nowMs)
        : this.chooseDestination(selection.placeId);
    }
    const map = this.engine.getMap();
    const snapped = map === undefined ? undefined : snapToRoad(map, selection.point);
    if (snapped === undefined || isNoUsableRoad(snapped)) return this.refuse(tapNotOnFloor());
    this.lastUsedChooser = which;
    if (which === "start") {
      this.engine.feedPosition(
        { x: snapped.x, y: snapped.y, headingDegrees: CHOSEN_HEADING_DEGREES },
        nowMs,
      );
      this.startRoomId = undefined;
      return this.plan(startSnapped(snapped.x, snapped.y));
    }
    this.destinationRoomId = undefined;
    this.destinationPoint = { x: selection.point.x, y: selection.point.y };
    return this.plan(destinationSnapped(snapped.x, snapped.y));
  }

  private findRoom(roomId: string): PlaceData | undefined {
    return this.rooms.find((room) => room.id === roomId);
  }

  /** A refused choice changes nothing: the earlier route and Steps stand. */
  private refuse(message: string): ChoiceOutcome {
    return { message, steps: this.steps, routeFound: this.steps.length > 0 };
  }

  /**
   * Find the route to the current destination and build the Steps. Every
   * failure path clears the older Steps, so a failed route never leaves the
   * Steps of an earlier one on show.
   */
  private plan(choiceLine: string): ChoiceOutcome {
    const destinationName = this.destinationName();
    if (destinationName === undefined) {
      return this.noRoute(choiceLine);
    }
    if (this.destinationRoomId !== undefined && this.destinationRoomId === this.startRoomId) {
      this.engine.clearDestination();
      return this.noRoute(alreadyThere(destinationName));
    }
    const target =
      this.destinationRoomId !== undefined
        ? { placeId: this.destinationRoomId }
        : this.destinationPoint !== undefined
          ? { point: this.destinationPoint }
          : undefined;
    if (target === undefined) return this.noRoute(choiceLine);
    const found = this.engine.setDestination(target);
    if ("parts" in found) {
      this.steps = buildSteps(found, destinationName);
      return { message: choiceLine, steps: this.steps, routeFound: true };
    }
    if ("reason" in found) {
      return this.noRoute(noWay(found.reason, found.message));
    }
    return this.noRoute(routeProblem(found.message));
  }

  private destinationName(): string | undefined {
    if (this.destinationRoomId !== undefined) return this.findRoom(this.destinationRoomId)?.name;
    return this.destinationPoint === undefined ? undefined : tappedSpotName();
  }

  private noRoute(message: string): ChoiceOutcome {
    this.steps = [];
    return { message, steps: this.steps, routeFound: false };
  }
}
