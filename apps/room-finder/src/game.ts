// Game core: owns the Engine, the Rooms, and the visitor's two choices
// (where I am, where I go). Pure of DOM and clock: every call that moves the
// position takes `nowMs` from the caller (main.ts supplies it).
import { Engine, headingOfSegment, isNoUsableRoad, snapToRoad } from "@kit/index.js";
import type { FullMapSelection, PlaceData, Position, Route } from "@kit/index.js";

import { ENGINE_OPTIONS } from "./engine-options.js";
import { buildRouteLink, parseRouteLink } from "./link/route-link.js";
import { STEP_LENGTH_WORLD_UNITS, stepPosition } from "./position/position-step.js";
import type { StepDirection } from "./position/position-step.js";
import { RerouteDetector } from "./run-link/reroute-detector.js";
import { buildSteps } from "./steps/step-builder.js";
import type { Step } from "./steps/step-builder.js";
import {
  alreadyThere,
  cannotStep,
  destinationSetTo,
  destinationSnapped,
  mapLoadError,
  moveProblem,
  noWay,
  rerouteNotice,
  routeCleared,
  routeProblem,
  startSetTo,
  startSnapped,
  tapNotOnFloor,
  tappedSpotName,
  turnedOnSpot,
  unknownPlace,
} from "./voice.js";
import type { ChooserKind } from "./voice.js";
import { ENTRANCE_ID } from "./map/clinic-layout.js";

export type StartResult =
  | { ok: true; rooms: readonly PlaceData[] }
  | { ok: false; message: string };

export interface GameDeps {
  /** An engine without a map. Defaults to one that writes distances in the voice layer's unit. */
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

/**
 * What a move (a step, or a frame that kept the position fed) did. `message`
 * is empty when there is nothing to say; `changed` is true when the page
 * should redraw the Steps or the chosen Rooms.
 */
export interface MoveOutcome extends ChoiceOutcome {
  changed: boolean;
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
  /** The Room a Route_Link names as the start: the last Room chosen as start. */
  private linkFromId: string | undefined;
  /** True while the "move me here" control is on. */
  private placeMode = false;
  private readonly rerouteDetector: RerouteDetector;
  /** The engine message of the last refused position, to tell it once. */
  private lastMoveProblem: string | undefined;
  /** The time of the last position the engine accepted. */
  private lastFeedMs = 0;

  constructor(deps: GameDeps) {
    this.engine = deps.engine ?? new Engine(ENGINE_OPTIONS);
    this.mapText = deps.mapText;
    this.rerouteDetector = new RerouteDetector(this.engine);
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
    this.linkFromId = undefined;
    this.placeMode = false;
    this.lastMoveProblem = undefined;
    const result = this.engine.loadMap(this.mapText);
    if ("errors" in result) {
      return { ok: false, message: mapLoadError(result.errors[0]?.message ?? "") };
    }
    this.rooms = this.engine.getPlaces();
    this.started = true;
    const entrance = this.rooms.find((room) => room.id === ENTRANCE_ID);
    if (entrance !== undefined) {
      this.feedEngine({ x: entrance.x, y: entrance.y, headingDegrees: CHOSEN_HEADING_DEGREES }, nowMs);
      this.startRoomId = entrance.id;
      this.linkFromId = entrance.id;
    }
    this.rerouteDetector.reset();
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

  /** The engine's guidance sentence, unchanged (never passed through the voice layer). */
  getGuidanceSentence(): string {
    return this.engine.getGuidanceSentence();
  }

  /** The whole distance left along the route, or undefined with no route or on arrival. */
  getDistanceLeft(): number | undefined {
    const guidance = this.engine.getGuidance();
    if (!guidance.active || guidance.arrived === true) return undefined;
    return guidance.distanceLeftWorldUnits;
  }

  /**
   * The name of the Room (or tapped spot) the visitor has arrived at, or
   * undefined while they are still on the way or there is no route. The
   * engine decides arrival; this only names the destination.
   */
  getArrivalName(): string | undefined {
    const guidance = this.engine.getGuidance();
    if (!guidance.active || guidance.arrived !== true) return undefined;
    return this.destinationName();
  }

  /** The name of the Room (or tapped spot) the visitor goes to, or undefined with no destination. */
  getDestinationName(): string | undefined {
    return this.destinationName();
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
    this.feedEngine({ x: room.x, y: room.y, headingDegrees: CHOSEN_HEADING_DEGREES }, nowMs);
    this.startRoomId = room.id;
    this.linkFromId = room.id;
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
    if (this.placeMode) return this.placeHere(selection, nowMs);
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
      this.feedEngine({ x: snapped.x, y: snapped.y, headingDegrees: CHOSEN_HEADING_DEGREES }, nowMs);
      this.startRoomId = undefined;
      this.linkFromId = undefined;
      return this.plan(startSnapped(snapped.x, snapped.y));
    }
    this.destinationRoomId = undefined;
    this.destinationPoint = { x: selection.point.x, y: selection.point.y };
    return this.plan(destinationSnapped(snapped.x, snapped.y));
  }

  /**
   * Forget the destination, the route and the Steps. The position and the
   * start Room stay, so a new destination can be chosen at once.
   */
  clearRoute(): ChoiceOutcome {
    this.engine.clearDestination();
    this.destinationRoomId = undefined;
    this.destinationPoint = undefined;
    this.rerouteDetector.reset();
    return this.noRoute(routeCleared());
  }

  /** Turn the "move me here" control on or off. */
  setPlaceMode(on: boolean): void {
    this.placeMode = on;
  }

  isPlaceMode(): boolean {
    return this.placeMode;
  }

  /**
   * One Position_Step in a direction, fed to the engine with the new
   * position, its heading and `nowMs`. The buttons and the arrow keys both
   * come here.
   */
  step(direction: StepDirection, nowMs: number): MoveOutcome {
    const map = this.engine.getMap();
    const position = this.engine.getPosition();
    if (!this.started || map === undefined || position === undefined) return this.quiet();
    const next = stepPosition(map, position, direction, STEP_LENGTH_WORLD_UNITS);
    let leftRoom = false;
    const moved = next.x !== position.x || next.y !== position.y;
    if (moved) {
      leftRoom = this.startRoomId !== undefined;
      this.startRoomId = undefined;
    }
    const outcome = this.feed(next, nowMs, leftRoom);
    // A press that did not move the visitor is said in words, so it never
    // looks like a button that does nothing. A line of the feed itself (a
    // refused position, a new route) comes first.
    if (moved || outcome.message !== "") return outcome;
    const line =
      direction === "left" || direction === "right" ? turnedOnSpot(direction) : cannotStep(direction);
    return { ...outcome, message: line, changed: true };
  }

  /**
   * Put the visitor at (x, y) and feed it to the engine at once, keeping
   * the heading. No Position_Step is taken. Used by the Test_Probe for test
   * setup; `nowMs` comes from the caller.
   */
  placeAt(x: number, y: number, nowMs: number): MoveOutcome {
    if (!this.started) return this.quiet();
    const heading = this.engine.getPosition()?.headingDegrees ?? CHOSEN_HEADING_DEGREES;
    const before = this.engine.getPosition();
    const moved =
      Number.isFinite(x) && Number.isFinite(y) && (before === undefined || before.x !== x || before.y !== y);
    const leftRoom = moved && this.startRoomId !== undefined;
    if (moved) this.startRoomId = undefined;
    return this.feed({ x, y, headingDegrees: heading }, nowMs, leftRoom);
  }

  /**
   * Put the visitor at a point of the route, facing along it, and feed it
   * to the engine. Used by the route walker; `nowMs` comes from the caller.
   */
  walkTo(x: number, y: number, headingDegrees: number, nowMs: number): MoveOutcome {
    const before = this.engine.getPosition();
    if (!this.started || before === undefined) return this.quiet();
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(headingDegrees)) return this.quiet();
    const moved = before.x !== x || before.y !== y;
    const leftRoom = moved && this.startRoomId !== undefined;
    if (moved) this.startRoomId = undefined;
    return this.feed({ x, y, headingDegrees }, nowMs, leftRoom);
  }

  /**
   * Which Step the visitor is on now, from the distance left: 0 for the
   * first, and the number of Steps once all are walked (on arrival).
   * Undefined when there are no Steps.
   */
  getCurrentStepIndex(): number | undefined {
    if (this.steps.length === 0) return undefined;
    const guidance = this.engine.getGuidance();
    if (!guidance.active) return undefined;
    if (guidance.arrived === true) return this.steps.length;
    const total = this.steps.reduce((sum, step) => sum + step.distanceWorldUnits, 0);
    const left = guidance.distanceLeftWorldUnits;
    if (left === undefined) return undefined;
    const walked = total - left;
    let end = 0;
    for (let index = 0; index < this.steps.length; index += 1) {
      end += this.steps[index]!.distanceWorldUnits;
      if (walked < end - 0.01) return index;
    }
    return this.steps.length - 1;
  }

  /**
   * Feed the current position again at `nowMs`, so the engine's reroute
   * delay can pass while the visitor stands still off the route.
   */
  frame(nowMs: number): MoveOutcome {
    const position = this.engine.getPosition();
    if (!this.started || position === undefined) return this.quiet();
    return this.feed(position, nowMs, false);
  }

  /**
   * Open a link fragment such as `#from=a&to=b`. An id that is not a Room on
   * this floor is told and its half dropped; no route is made to a place that
   * is not there.
   */
  applyRouteLink(fragment: string, nowMs: number): ChoiceOutcome {
    const parsed = parseRouteLink(fragment);
    if ("error" in parsed) return this.refuse(parsed.error);
    const lines: string[] = [];
    const from = this.findRoom(parsed.from);
    const to = this.findRoom(parsed.to);
    if (from === undefined) lines.push(unknownPlace(parsed.from));
    if (to === undefined) lines.push(unknownPlace(parsed.to));
    const unknownLines = [...lines];
    if (from === undefined && to === undefined) return this.refuse(lines.join(" "));
    if (from !== undefined) {
      this.feedEngine({ x: from.x, y: from.y, headingDegrees: CHOSEN_HEADING_DEGREES }, nowMs);
      this.startRoomId = from.id;
      this.linkFromId = from.id;
      lines.push(startSetTo(from.name));
    }
    if (to !== undefined) {
      this.destinationRoomId = to.id;
      this.destinationPoint = undefined;
      lines.push(destinationSetTo(to.name));
    }
    const outcome = this.plan(lines.join(" "));
    // "Already there" and "no way" replace the choice line; the note about a
    // place not on the floor must still reach the visitor.
    const missing = unknownLines.filter((line) => !outcome.message.includes(line));
    if (missing.length === 0) return outcome;
    return { ...outcome, message: [...missing, outcome.message].join(" ") };
  }

  /**
   * The link to the route now chosen, built on `origin`; undefined when the
   * start or the destination is not a Room (a tapped spot has no id), or
   * when both are the same Room.
   */
  currentRouteLink(origin: string): string | undefined {
    if (this.linkFromId === undefined || this.destinationRoomId === undefined) return undefined;
    // The visitor walked away from the start Room and then chose that Room as
    // the destination: a link from a Room to itself would open as "already
    // there", not as this route, so there is no link.
    if (this.linkFromId === this.destinationRoomId) return undefined;
    return buildRouteLink(origin, this.linkFromId, this.destinationRoomId);
  }

  private quiet(): MoveOutcome {
    return { message: "", steps: this.steps, routeFound: this.steps.length > 0, changed: false };
  }

  private feed(position: Position, nowMs: number, leftRoom: boolean): MoveOutcome {
    const error = this.feedEngine(position, nowMs);
    if (error !== undefined) {
      // The page feeds the position every frame, so the same refusal can
      // repeat; each message is told once until a position is accepted.
      if (error.message === this.lastMoveProblem) return this.quiet();
      this.lastMoveProblem = error.message;
      return {
        message: moveProblem(error.message),
        steps: this.steps,
        routeFound: this.steps.length > 0,
        changed: true,
      };
    }
    this.lastMoveProblem = undefined;
    if (!this.rerouteDetector.observe()) {
      return { ...this.quiet(), changed: leftRoom };
    }
    const route = this.engine.getRoute();
    const name = this.destinationName();
    this.steps = route !== undefined && name !== undefined ? this.stepsFor(route, name) : [];
    return {
      message: rerouteNotice(),
      steps: this.steps,
      routeFound: this.steps.length > 0,
      changed: true,
    };
  }

  /** Tap placement (the position control's toggle): a tap puts the visitor on the snapped point, with no step taken. */
  private placeHere(selection: FullMapSelection, nowMs: number): ChoiceOutcome {
    const map = this.engine.getMap();
    const room = selection.kind === "place" ? this.findRoom(selection.placeId) : undefined;
    if (selection.kind === "place" && room === undefined) {
      return this.refuse(unknownPlace(selection.placeId));
    }
    const target = room ?? (selection.kind === "point" ? selection.point : undefined);
    const snapped = map === undefined || target === undefined ? undefined : snapToRoad(map, target);
    if (snapped === undefined || isNoUsableRoad(snapped)) return this.refuse(tapNotOnFloor());
    const heading = this.engine.getPosition()?.headingDegrees ?? CHOSEN_HEADING_DEGREES;
    const error = this.feedEngine({ x: snapped.x, y: snapped.y, headingDegrees: heading }, nowMs);
    if (error !== undefined) return this.refuse(moveProblem(error.message));
    this.startRoomId = room?.id;
    this.linkFromId = room?.id;
    return this.plan(room !== undefined ? startSetTo(room.name) : startSnapped(snapped.x, snapped.y));
  }

  /** Feed to the engine and remember the time, so a later heading change can be fed at the same time. */
  private feedEngine(position: Position, nowMs: number): ReturnType<Engine["feedPosition"]> {
    const error = this.engine.feedPosition(position, nowMs);
    if (error === undefined) this.lastFeedMs = nowMs;
    return error;
  }

  /**
   * A route was just set or replaced and the visitor has not walked along
   * it: turn the visitor to face the first stretch. The place does not
   * change, so the position stays on the route and no reroute can start.
   */
  private headAlongRoute(route: Route): void {
    const position = this.engine.getPosition();
    if (position === undefined) return;
    const first = route.parts.find(
      (part) => part.end.x !== part.start.x || part.end.y !== part.start.y,
    );
    if (first === undefined) return;
    const headingDegrees = headingOfSegment(first.start, first.end);
    this.feedEngine({ x: position.x, y: position.y, headingDegrees }, this.lastFeedMs);
  }

  private stepsFor(route: Route, destinationName: string): Step[] {
    const room =
      this.destinationRoomId === undefined ? undefined : this.findRoom(this.destinationRoomId);
    return buildSteps(route, destinationName, room === undefined ? undefined : { x: room.x, y: room.y });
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
    this.rerouteDetector.reset();
    if ("parts" in found) {
      this.headAlongRoute(found);
      this.steps = this.stepsFor(found, destinationName);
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
