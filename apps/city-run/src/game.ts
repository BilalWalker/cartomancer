// Game core: owns the car, the run state and the timer, and feeds the
// engine. Pure of DOM and clock: time arrives only through `frame`.
import type { Destination, Engine, FullMapSelection, NoWayReason, PlaceData } from "@kit/index.js";

import type { Car } from "./driving/car.js";
import { Odometer } from "./driving/odometer.js";
import { FixedStepper } from "./driving/stepper.js";
import { driveStep, makeDriveWorld } from "./driving/world-step.js";
import type { DriveWorld } from "./driving/world-step.js";
import type { Controls } from "./input/controls.js";
import { pickDestination } from "./run/picker.js";
import { createRng } from "./run/rng.js";
import type { Rng } from "./run/rng.js";
import { RerouteDetector } from "./run/reroute-detector.js";
import { RunState } from "./run/run-state.js";
import type { RunPhase, RunResult } from "./run/run-state.js";
import { parMs } from "./run/score.js";
import { markerName, noReachablePlace, noStartPlace, noSuchPlace } from "./voice.js";

export const DEFAULT_START_PLACE = "depot";

export type StartResult =
  | { ok: true; destination: PlaceData }
  | { ok: false; message: string };

export type ChooseResult =
  | { ok: true; destination?: PlaceData; routeLengthUnits: number }
  | { ok: false; message: string };

export interface GameDeps {
  /** An engine that already has the city map loaded. */
  engine: Engine;
  seed: number;
  startPlaceId?: string;
  /** The shore of the land as a closed polygon; the car cannot drive past it. */
  land?: readonly { x: number; y: number }[];
  /** The shores of further lands the car may also drive on. */
  otherLands?: readonly (readonly { x: number; y: number }[])[];
}

export interface FrameSummary {
  phase: RunPhase;
  car: Car;
  elapsedMs: number;
  distanceUnits: number;
  speed: number;
  guidanceSentence: string;
  distanceLeft: number | undefined;
  destinationName: string | undefined;
  /** True when the engine replaced the route during this frame. */
  rerouted: boolean;
  message?: string;
  /** The engine's reason behind `message`, set together with it. */
  messageReason?: NoWayReason;
  result?: RunResult;
}


export class Game {
  private readonly engine: Engine;
  private readonly world: DriveWorld;
  private readonly startPlaceId: string;
  private readonly rng: Rng;
  private readonly stepper = new FixedStepper();
  private readonly odometer = new Odometer();
  private readonly run = new RunState();
  private readonly detector: RerouteDetector;
  private car: Car = { x: 0, y: 0, headingDegrees: 0, speed: 0 };
  private destination: PlaceData | undefined;
  private activeDestination: Destination | undefined;
  private overlayPaused = false;
  private previousId: string | undefined;
  private result: RunResult | undefined;
  private clockMs = 0;

  constructor(deps: GameDeps) {
    this.engine = deps.engine;
    this.world = makeDriveWorld(deps.engine.getMap()!, deps.land, deps.otherLands);
    this.startPlaceId = deps.startPlaceId ?? DEFAULT_START_PLACE;
    this.rng = createRng(deps.seed);
    this.detector = new RerouteDetector(deps.engine);
  }

  /** Put the car at the start place and begin the first run. */
  start(): StartResult {
    if (!this.restartCar()) return { ok: false, message: noStartPlace() };
    return this.beginRun((attempt) =>
      pickDestination(
        {
          places: this.engine.getPlaces(),
          car: this.car,
          previousId: this.previousId,
          rng: this.rng,
        },
        attempt,
      ),
    );
  }

  /** Put the car at the start place and begin a run to exactly `placeId`. */
  startRunTo(placeId: string): StartResult {
    if (!this.restartCar()) return { ok: false, message: noStartPlace() };
    return this.beginRun((attempt) => {
      const place = this.engine.getPlaces().find((p) => p.id === placeId);
      if (!place) return undefined;
      return attempt(place) ? place : undefined;
    }, noSuchPlace());
  }

  /**
   * Begin a new run to a new destination from where the car is now. The
   * car stays in place (stopped). Allowed in any phase. When no place has
   * a route, the phase becomes `ready` and the message says why.
   */
  nextRun(): StartResult {
    this.result = undefined;
    this.stepper.reset();
    this.odometer.reset();
    this.car = { ...this.car, speed: 0 };
    this.feed(this.clockMs);
    return this.beginRun((attempt) =>
      pickDestination(
        {
          places: this.engine.getPlaces(),
          car: this.car,
          previousId: this.previousId,
          rng: this.rng,
        },
        attempt,
      ),
    );
  }

  /**
   * The player picked a destination on the full map. The page passes this
   * method as the full map's `onSelect`, so the game decides; without
   * `onSelect` the view would call `engine.setDestination` itself and the
   * game would not know. On a route: a NEW run starts from where the car
   * stands (elapsed 0, distance 0, result cleared, new par, any phase). The
   * car is not moved, but it is stopped (speed 0) so a pick never causes a
   * surprise start. On no way or bad input: `ok: false` with a plain
   * message and the previous run is left as it was. The engine drops its
   * route on a no-way answer, so the previous destination is set again.
   * Page order after a pick: `chooseDestination`, then `setOverlayOpen(false)`.
   */
  chooseDestination(selection: FullMapSelection): ChooseResult {
    const target: Destination =
      selection.kind === "place" ? { placeId: selection.placeId } : { point: selection.point };
    const previous = this.activeDestination;
    const answer = this.engine.setDestination(target);
    if (!("parts" in answer)) {
      if ("reason" in answer) {
        // The engine replaced its state with the no-way result; undo that.
        if (previous) this.engine.setDestination(previous);
        else this.engine.clearDestination();
        this.detector.reset();
      }
      return { ok: false, message: answer.message };
    }
    const place =
      "placeId" in target ? this.engine.getPlaces().find((p) => p.id === target.placeId) : undefined;
    this.activeDestination = target;
    this.destination = place;
    if (place) this.previousId = place.id;
    this.result = undefined;
    this.overlayPaused = false;
    this.stepper.reset();
    this.odometer.reset();
    this.car = { ...this.car, speed: 0 };
    this.detector.reset();
    this.run.start(parMs(answer.lengthWorldUnits));
    this.faceRoute();
    const ok: ChooseResult = { ok: true, routeLengthUnits: answer.lengthWorldUnits };
    if (place) ok.destination = place;
    return ok;
  }

  /**
   * A full-screen overlay (the full map) opened or closed. Opening pauses a
   * driving run: the car and the timer stand still while `frame` still
   * feeds the engine, so views keep drawing. Closing resumes only a run
   * that this call paused; `ready` and `arrived` stay as they are, and a
   * run already driving (after a manual pick) is not touched.
   */
  setOverlayOpen(open: boolean): void {
    if (open) {
      if (this.run.phase !== "driving") return;
      this.run.pause();
      this.overlayPaused = true;
      this.car = { ...this.car, speed: 0 };
      return;
    }
    if (!this.overlayPaused) return;
    this.overlayPaused = false;
    this.run.resume();
  }

  /** Reset the car and counters at the start place; false if it is missing. */
  private restartCar(): boolean {
    const place = this.engine.getPlaces().find((p) => p.id === this.startPlaceId);
    if (!place) return false;
    this.car = { x: place.x, y: place.y, headingDegrees: 0, speed: 0 };
    this.result = undefined;
    this.stepper.reset();
    this.odometer.reset();
    this.feed(this.clockMs);
    return true;
  }

  /**
   * Advance one frame. `dtMs` is the time since the last frame. `nowMs` is
   * the frame-loop timestamp for the engine; it must be monotonic (never
   * lower than the value of an earlier frame). A lower value is raised to
   * the last one used.
   */
  frame(dtMs: number, nowMs: number, controls: Controls): FrameSummary {
    for (const stepMs of this.stepper.advance(dtMs)) {
      if (this.run.phase !== "driving") break;
      this.stepOnce(stepMs, controls);
    }
    const stamp = Number.isFinite(nowMs) && nowMs > this.clockMs ? nowMs : this.clockMs;
    this.feed(stamp);
    const guidance = this.engine.getGuidance();
    let rerouted = false;
    if (this.run.phase === "driving" || this.run.phase === "paused") {
      rerouted = this.detector.observe();
      if (guidance.arrived) this.result = this.run.arrive();
    }
    return this.summary(rerouted, guidance.distanceLeftWorldUnits);
  }

  /**
   * Put the car at a position, stopped, and tell the engine. For tests and
   * the Test_Probe only (moving the car off the route): the run, the timer
   * and the distance counter go on as they are, and the engine decides on
   * a reroute from the following frames. Non-finite numbers are ignored.
   */
  placeCar(x: number, y: number, headingDegrees: number): boolean {
    if (![x, y, headingDegrees].every(Number.isFinite)) return false;
    this.car = { x, y, headingDegrees, speed: 0 };
    this.stepper.reset();
    this.feed(this.clockMs);
    return true;
  }

  getResult(): RunResult | undefined {
    return this.result;
  }
  getCar(): Car {
    return this.car;
  }
  getRunPhase(): RunPhase {
    return this.run.phase;
  }
  getElapsedMs(): number {
    return this.run.elapsedMs;
  }
  getDistanceUnits(): number {
    return this.run.distanceUnits;
  }
  getDestination(): PlaceData | undefined {
    return this.destination;
  }

  private stepOnce(stepMs: number, controls: Controls): void {
    const before = this.car;
    this.car = driveStep(this.world, before, controls, stepMs);
    const total = this.odometer.distance;
    this.odometer.add(before, this.car);
    this.run.tick(stepMs, this.odometer.distance - total);
  }

  private feed(timestampMs: number): void {
    this.clockMs = timestampMs;
    const { x, y, headingDegrees } = this.car;
    this.engine.feedPosition({ x, y, headingDegrees }, timestampMs);
  }

  private beginRun(
    choose: (attempt: (candidate: PlaceData) => boolean) => PlaceData | undefined,
    defaultMessage: string = noReachablePlace(),
  ): StartResult {
    let lastMessage = defaultMessage;
    let lengthUnits = 0;
    const place = choose((candidate) => {
      const answer = this.engine.setDestination({ placeId: candidate.id });
      if ("parts" in answer) {
        lengthUnits = answer.lengthWorldUnits;
        return true;
      }
      lastMessage = answer.message;
      return false;
    });
    if (!place) {
      this.engine.clearDestination();
      this.destination = undefined;
      this.activeDestination = undefined;
      this.overlayPaused = false;
      this.run.reset();
      return { ok: false, message: lastMessage };
    }
    this.destination = place;
    this.activeDestination = { placeId: place.id };
    this.overlayPaused = false;
    this.previousId = place.id;
    this.detector.reset();
    this.run.start(parMs(lengthUnits));
    this.faceRoute();
    return { ok: true, destination: place };
  }

  /** Turn the stopped car toward the first part of the route. */
  private faceRoute(): void {
    const first = this.engine.getRoute()?.parts[0];
    if (!first) return;
    const dx = first.end.x - first.start.x;
    const dy = first.end.y - first.start.y;
    if (dx === 0 && dy === 0) return;
    const headingDegrees = (Math.atan2(dy, dx) * 180) / Math.PI;
    this.car = { ...this.car, headingDegrees };
    this.feed(this.clockMs);
    this.detector.reset();
  }

  private summary(rerouted: boolean, distanceLeft: number | undefined): FrameSummary {
    const summary: FrameSummary = {
      phase: this.run.phase,
      car: this.car,
      elapsedMs: this.run.elapsedMs,
      distanceUnits: this.run.distanceUnits,
      speed: this.car.speed,
      guidanceSentence: this.engine.getGuidanceSentence(),
      distanceLeft,
      // A spot picked on the map has no place name: it is the player's own marker.
      destinationName:
        this.destination?.name ??
        (this.activeDestination !== undefined && "point" in this.activeDestination ? markerName() : undefined),
      rerouted,
    };
    if (this.result) summary.result = this.result;
    // A named place or the player's own marker: either can lose its way mid-run.
    const noWay = this.activeDestination ? this.engine.getLastNoWayResult() : undefined;
    if (noWay) {
      summary.message = noWay.message;
      summary.messageReason = noWay.reason;
    }
    return summary;
  }
}
