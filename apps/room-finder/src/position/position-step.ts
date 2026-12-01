// One step of the visitor along the corridor graph. Pure: no clock, no DOM.
import { headingOfSegment, isNoUsableRoad, snapToRoad } from "@kit/index.js";
import type { EngineMap, Position } from "@kit/index.js";
import { insideBlockedArea } from "../geometry-helpers.js";
import type { Point } from "../geometry-helpers.js";

/** Length of one Position_Step, in world units (metres): about one stride. */
export const STEP_LENGTH_WORLD_UNITS = 1;

export type StepDirection = "forward" | "back" | "left" | "right";

/** How far from the current point a corridor may start and still count as a branch here. */
const BRANCH_TOLERANCE = 0.5;
/** At a node, forward only continues onto a corridor within this many degrees of the heading. */
const CONTINUE_LIMIT_DEGREES = 60;
/** A left or right step needs a branch within this many degrees of the turned heading. */
const BRANCH_LIMIT_DEGREES = 45;
const EPS = 1e-9;
const MAX_HOPS = 64;

interface Segment {
  id: string;
  fromId: string;
  toId: string;
  from: Point;
  to: Point;
  length: number;
}

interface Candidate {
  segment: Segment;
  sign: 1 | -1;
  along: number;
  /** How far the current point is from this corridor. */
  gap: number;
  remaining: number;
  heading: number;
}

function normalise(degrees: number): number {
  return ((degrees % 360) + 360) % 360;
}

function angleDiff(a: number, b: number): number {
  const d = Math.abs(normalise(a) - normalise(b));
  return d > 180 ? 360 - d : d;
}

function usableSegments(map: EngineMap): Segment[] {
  const nodes = new Map<string, Point>();
  for (const node of map.nodes) nodes.set(node.id, node);
  const segments: Segment[] = [];
  for (const road of map.roads) {
    if (!map.usableRoadIds.has(road.id)) continue;
    const from = nodes.get(road.fromNodeId);
    const to = nodes.get(road.toNodeId);
    if (!from || !to) continue;
    const length = Math.hypot(to.x - from.x, to.y - from.y);
    if (length === 0) continue;
    segments.push({ id: road.id, fromId: road.fromNodeId, toId: road.toNodeId, from, to, length });
  }
  segments.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  return segments;
}

function travelHeading(segment: Segment, sign: 1 | -1): number {
  return sign > 0
    ? normalise(headingOfSegment(segment.from, segment.to))
    : normalise(headingOfSegment(segment.to, segment.from));
}

function pointAt(segment: Segment, along: number): Point {
  const t = along / segment.length;
  return {
    x: segment.from.x + (segment.to.x - segment.from.x) * t,
    y: segment.from.y + (segment.to.y - segment.from.y) * t,
  };
}

/** Every way to walk along a usable corridor that passes near the point. */
function candidatesAt(segments: Segment[], p: Point): Candidate[] {
  const result: Candidate[] = [];
  for (const segment of segments) {
    const dx = segment.to.x - segment.from.x;
    const dy = segment.to.y - segment.from.y;
    const raw = ((p.x - segment.from.x) * dx + (p.y - segment.from.y) * dy) / segment.length;
    const along = Math.min(segment.length, Math.max(0, raw));
    const q = pointAt(segment, along);
    const gap = Math.hypot(p.x - q.x, p.y - q.y);
    if (gap > BRANCH_TOLERANCE) continue;
    for (const sign of [1, -1] as const) {
      result.push({
        segment,
        sign,
        along,
        gap,
        remaining: sign > 0 ? segment.length - along : along,
        heading: travelHeading(segment, sign),
      });
    }
  }
  return result;
}

/**
 * Walks `length` along a corridor. At a node it continues onto the other
 * corridor closest to the travel heading (within the limit), or stops there.
 */
function walk(
  segments: Segment[],
  start: Candidate,
  length: number,
): { point: Point; heading: number } {
  let segment = start.segment;
  let sign = start.sign;
  let along = start.along;
  let heading = start.heading;
  let left = length;
  for (let hop = 0; hop < MAX_HOPS; hop += 1) {
    const remaining = sign > 0 ? segment.length - along : along;
    if (left <= remaining + EPS) {
      along += sign * Math.min(left, remaining);
      return { point: pointAt(segment, along), heading };
    }
    left -= remaining;
    along = sign > 0 ? segment.length : 0;
    const nodeId = sign > 0 ? segment.toId : segment.fromId;
    const nodePoint = sign > 0 ? segment.to : segment.from;

    let best: Candidate | undefined;
    let bestDiff = Infinity;
    for (const other of segments) {
      if (other.id === segment.id || other.fromId === other.toId) continue;
      let outSign: 1 | -1;
      if (other.fromId === nodeId) outSign = 1;
      else if (other.toId === nodeId) outSign = -1;
      else continue;
      const outHeading = travelHeading(other, outSign);
      const diff = angleDiff(outHeading, heading);
      if (diff <= CONTINUE_LIMIT_DEGREES && diff < bestDiff) {
        bestDiff = diff;
        best = {
          segment: other,
          sign: outSign,
          along: outSign > 0 ? 0 : other.length,
          gap: 0,
          remaining: other.length,
          heading: outHeading,
        };
      }
    }
    if (!best) return { point: { x: nodePoint.x, y: nodePoint.y }, heading };
    segment = best.segment;
    sign = best.sign;
    along = best.along;
    heading = best.heading;
  }
  return { point: pointAt(segment, along), heading };
}

/**
 * Moves the visitor one step along the corridor graph. A step that cannot be
 * taken (no usable corridor, or it would land inside a blocked area) returns
 * the position as it was, heading included.
 */
export function stepPosition(
  map: EngineMap,
  position: Position,
  direction: StepDirection,
  stepLengthWorldUnits: number,
): Position {
  if (
    !Number.isFinite(position.x) ||
    !Number.isFinite(position.y) ||
    !Number.isFinite(position.headingDegrees) ||
    !Number.isFinite(stepLengthWorldUnits) ||
    stepLengthWorldUnits < 0
  ) {
    return position;
  }
  const snapped = snapToRoad(map, position);
  if (isNoUsableRoad(snapped)) return position;

  const segments = usableSegments(map);
  const here: Point = { x: snapped.x, y: snapped.y };
  const candidates = candidatesAt(segments, here);
  if (candidates.length === 0) return position;

  if (direction === "left" || direction === "right") {
    const target = normalise(position.headingDegrees + (direction === "right" ? 90 : -90));
    let best: Candidate | undefined;
    let bestDiff = Infinity;
    for (const c of candidates) {
      if (c.remaining <= EPS) continue;
      const diff = angleDiff(c.heading, target);
      if (diff > BRANCH_LIMIT_DEGREES) continue;
      if (best === undefined || diff < bestDiff - EPS || (Math.abs(diff - bestDiff) <= EPS && c.gap < best.gap - EPS)) {
        bestDiff = diff;
        best = c;
      }
    }
    if (!best) return { x: position.x, y: position.y, headingDegrees: target };
    const moved = walk(segments, best, stepLengthWorldUnits);
    if (insideBlockedArea(map, moved.point)) return position;
    return { x: moved.point.x, y: moved.point.y, headingDegrees: moved.heading };
  }

  const wanted = direction === "forward" ? position.headingDegrees : position.headingDegrees + 180;
  let best: Candidate | undefined;
  let bestDiff = Infinity;
  for (const c of candidates) {
    const diff = angleDiff(c.heading, wanted);
    const better =
      best === undefined ||
      diff < bestDiff - EPS ||
      (Math.abs(diff - bestDiff) <= EPS &&
        (c.gap < best.gap - EPS ||
          (Math.abs(c.gap - best.gap) <= EPS && best.remaining <= EPS && c.remaining > EPS)));
    if (better) {
      bestDiff = diff;
      best = c;
    }
  }
  if (!best) return position;
  const moved = walk(segments, best, stepLengthWorldUnits);
  if (insideBlockedArea(map, moved.point)) return position;
  return {
    x: moved.point.x,
    y: moved.point.y,
    headingDegrees: direction === "forward" ? moved.heading : position.headingDegrees,
  };
}
