// The route walker: moves the visitor along the route by itself, so the
// guidance, the distance left and the steps can be watched changing without
// pressing a step button thirty times. Pure of DOM and clock: the page calls
// `tick` from its frame loop with the time that has passed.
//
// The walker keeps how far along the route it is. When the engine hands out
// another route (a new destination, or a new route after leaving the old
// one) it finds its place on that route from where the visitor stands.
import { headingOfSegment } from "@kit/index.js";
import type { Position, Route } from "@kit/index.js";

import type { MoveOutcome } from "./game.js";

/** Walking pace of the walker, in metres per second: a brisk walk doubled, so a 50 m route takes about 17 s. */
export const WALK_PACE_M_PER_S = 3;
/** The longest stretch fed to the engine in one piece, in metres: the engine follows steps, not jumps. */
export const WALK_FEED_M = 1;
/** A frame gap longer than this (a hidden tab) counts as this long, in milliseconds. */
export const WALK_FRAME_CAP_MS = 250;
/** The visitor counts as put somewhere else when this far from where the walker left them, in metres. */
const MOVED_AWAY_M = 1.5;
/** Joints that turn less than this many degrees are part of one straight stretch. */
const STRAIGHT_LIMIT_DEGREES = 30;

/** What the walker needs from the Game. */
export interface WalkerGame {
  getEngine(): { getRoute(): Route | undefined; getPosition(): Position | undefined } | undefined;
  /** Put the visitor at a point of the route, facing along it. */
  walkTo(x: number, y: number, headingDegrees: number, nowMs: number): MoveOutcome;
  /** The name arrived at, or undefined while on the way. */
  getArrivalName(): string | undefined;
}

export interface RouteWalker {
  /** Start walking; false when there is no route to walk. */
  start(): boolean;
  stop(): void;
  isWalking(): boolean;
  /** True when there is a route and its end has not been reached. */
  canWalk(): boolean;
  /** One frame of walking; undefined when the walker is not walking. */
  tick(dtMs: number, nowMs: number): MoveOutcome | undefined;
  /**
   * Go at once to the end of the straight stretch the visitor is on (the next
   * turn, or the destination). For visitors who asked for reduced motion:
   * nothing glides, each press is one stretch.
   */
  walkToNextTurn(nowMs: number): MoveOutcome | undefined;
}

interface Stretch {
  from: { x: number; y: number };
  to: { x: number; y: number };
  length: number;
  heading: number;
  /** Distance along the route at which the stretch starts. */
  startsAt: number;
}

function stretchesOf(route: Route): Stretch[] {
  const stretches: Stretch[] = [];
  let startsAt = 0;
  for (const part of route.parts) {
    const length = Math.hypot(part.end.x - part.start.x, part.end.y - part.start.y);
    if (length === 0) continue;
    stretches.push({
      from: part.start,
      to: part.end,
      length,
      heading: headingOfSegment(part.start, part.end),
      startsAt,
    });
    startsAt += length;
  }
  return stretches;
}

/** How far along the route the point of the route nearest to `p` is. */
function placeOnRoute(stretches: Stretch[], p: { x: number; y: number }): number {
  let best = 0;
  let bestGap = Infinity;
  for (const s of stretches) {
    const dx = s.to.x - s.from.x;
    const dy = s.to.y - s.from.y;
    const along = Math.min(s.length, Math.max(0, ((p.x - s.from.x) * dx + (p.y - s.from.y) * dy) / s.length));
    const gap = Math.hypot(p.x - (s.from.x + (dx * along) / s.length), p.y - (s.from.y + (dy * along) / s.length));
    if (gap < bestGap - 1e-9) {
      bestGap = gap;
      best = s.startsAt + along;
    }
  }
  return best;
}

function turnBetween(a: number, b: number): number {
  const d = Math.abs((((b - a) % 360) + 360) % 360);
  return d > 180 ? 360 - d : d;
}

export function createRouteWalker(game: WalkerGame): RouteWalker {
  let walking = false;
  let tracked: Route | undefined;
  let stretches: Stretch[] = [];
  let total = 0;
  let along = 0;
  /** The destination the walk was started for, as text, to tell another one. */
  let goal: string | undefined;
  /** Where the walker last put the visitor. */
  let lastPut: { x: number; y: number } | undefined;

  /**
   * True when the visitor chose something else while the walker walked: the
   * route now leads to another destination, or the visitor was put more than
   * a step away (a new "I am at", a tap with "move me here", a link). A step
   * button moves one metre and does not end the walk.
   */
  function overtaken(): boolean {
    const engine = game.getEngine();
    const route = engine?.getRoute();
    if (route === undefined || JSON.stringify(route.destination) !== goal) return true;
    const position = engine?.getPosition();
    if (lastPut === undefined || position === undefined) return false;
    return Math.hypot(position.x - lastPut.x, position.y - lastPut.y) > MOVED_AWAY_M;
  }

  /** Read the route again; true when there is one with some length. */
  function sync(): boolean {
    const engine = game.getEngine();
    const route = engine?.getRoute();
    if (route === undefined) {
      tracked = undefined;
      return false;
    }
    if (route !== tracked) {
      tracked = route;
      stretches = stretchesOf(route);
      total = stretches.reduce((sum, s) => sum + s.length, 0);
      const position = engine?.getPosition();
      along = position === undefined ? 0 : placeOnRoute(stretches, position);
    }
    return stretches.length > 0;
  }

  function pointAt(distance: number): { x: number; y: number; heading: number } {
    const s = stretches.find((stretch) => distance <= stretch.startsAt + stretch.length) ?? stretches[stretches.length - 1]!;
    const t = Math.min(1, Math.max(0, (distance - s.startsAt) / s.length));
    return { x: s.from.x + (s.to.x - s.from.x) * t, y: s.from.y + (s.to.y - s.from.y) * t, heading: s.heading };
  }

  /** Walk on by `distance`, in pieces the engine can follow. */
  function advance(distance: number, nowMs: number): MoveOutcome {
    const goal = Math.min(total, along + distance);
    let told: MoveOutcome | undefined;
    let last: MoveOutcome | undefined;
    while (along < goal - 1e-9) {
      along = Math.min(goal, along + WALK_FEED_M);
      const at = pointAt(along);
      last = game.walkTo(at.x, at.y, at.heading, nowMs);
      lastPut = { x: at.x, y: at.y };
      if (last.message !== "") told = last;
      // A line from the engine (a refused position, another route) ends this piece.
      if (told !== undefined) break;
    }
    const outcome = told ?? last ?? game.walkTo(pointAt(along).x, pointAt(along).y, pointAt(along).heading, nowMs);
    return { ...outcome, changed: true };
  }

  function atEnd(): boolean {
    return along >= total - 1e-6;
  }

  return {
    start() {
      if (!sync() || atEnd() || game.getArrivalName() !== undefined) return false;
      walking = true;
      goal = JSON.stringify(tracked?.destination);
      lastPut = undefined;
      return true;
    },
    stop() {
      walking = false;
    },
    isWalking: () => walking,
    canWalk: () => sync() && !atEnd() && game.getArrivalName() === undefined,
    tick(dtMs, nowMs) {
      if (!walking) return undefined;
      if (overtaken() || !sync()) {
        walking = false;
        return undefined;
      }
      const seconds = Math.min(WALK_FRAME_CAP_MS, Math.max(0, dtMs)) / 1000;
      if (seconds === 0) return undefined;
      const outcome = advance(WALK_PACE_M_PER_S * seconds, nowMs);
      if (atEnd()) walking = false;
      return outcome;
    },
    walkToNextTurn(nowMs) {
      if (!sync() || atEnd()) return undefined;
      // The end of the straight stretch the visitor is on.
      let index = stretches.findIndex((s) => along < s.startsAt + s.length - 1e-6);
      if (index < 0) index = stretches.length - 1;
      let end = stretches[index]!.startsAt + stretches[index]!.length;
      while (
        index + 1 < stretches.length &&
        turnBetween(stretches[index]!.heading, stretches[index + 1]!.heading) < STRAIGHT_LIMIT_DEGREES
      ) {
        index += 1;
        end = stretches[index]!.startsAt + stretches[index]!.length;
      }
      return advance(end - along, nowMs);
    },
  };
}
