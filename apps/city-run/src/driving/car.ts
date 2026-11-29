import type { Controls } from "../input/controls";

/** The car state. Speed is signed: reverse speeds are negative. */
export interface Car {
  readonly x: number;
  readonly y: number;
  /** Degrees clockwise from the +x axis, y pointing down. */
  readonly headingDegrees: number;
  /** World units per second along the heading. */
  readonly speed: number;
}

/** Where the car is. Off the road, speed is capped at OFF_ROAD_CAP. */
export interface Surface {
  readonly onRoad: boolean;
}

export const TOP_SPEED = 60;
export const REVERSE_SPEED = 20;
export const ACCELERATION = 40;
export const BRAKE_DECEL = 120;
export const COAST_DECEL = 20;
/** Degrees per second at full steering. */
export const TURN_RATE = 120;
/** 40% of top speed. */
export const OFF_ROAD_CAP = 24;

function safeDtSeconds(dtMs: number): number {
  return Number.isFinite(dtMs) && dtMs > 0 ? dtMs / 1000 : 0;
}

function coast(speed: number, dt: number): number {
  const d = COAST_DECEL * dt;
  if (speed > 0) return Math.max(0, speed - d);
  if (speed < 0) return Math.min(0, speed + d);
  return 0;
}

function accelerate(speed: number, dt: number): number {
  if (speed < 0) {
    // Moving backwards: brake first, then use the left-over time to accelerate.
    const braked = speed + BRAKE_DECEL * dt;
    if (braked <= 0) return braked;
    const leftover = braked / BRAKE_DECEL;
    return Math.min(TOP_SPEED, ACCELERATION * leftover);
  }
  return Math.min(TOP_SPEED, speed + ACCELERATION * dt);
}

function brake(speed: number, dt: number): number {
  if (speed > 0) return Math.max(0, speed - BRAKE_DECEL * dt);
  return Math.max(-REVERSE_SPEED, speed - ACCELERATION * dt);
}

/** Speed at and above which steering has its full effect. */
const FULL_STEER_SPEED = 15;

/** Turn in degrees for this step. Positive turns right (clockwise). */
function steerDegrees(controls: Controls, speed: number, dt: number): number {
  const input = (controls.right ? 1 : 0) - (controls.left ? 1 : 0); // both held: 0
  if (input === 0 || speed === 0) return 0;
  const scale = Math.min(1, Math.abs(speed) / FULL_STEER_SPEED);
  // Moving backwards the input flips sign, as in a real car: with the wheel
  // turned right the rear swings right, so the heading goes counter-clockwise.
  const direction = speed < 0 ? -input : input;
  return direction * TURN_RATE * scale * dt;
}

/** Heading is kept in [0, 360) whenever steering changes it. */
function normaliseHeading(degrees: number): number {
  const h = degrees % 360;
  return h < 0 ? h + 360 : h;
}

/**
 * Advance the car by `dtMs` milliseconds. Pure. A non-finite or negative
 * `dtMs` counts as 0. If throttle and brake are both held, brake wins.
 *
 * Steering uses the speed AFTER this step's speed update, the same speed
 * that moves the car, so a car that ends the step at rest does not turn.
 * The turn is applied before the move, so the new heading is the one the
 * car drives along in this step. Off the road, speed is clamped to
 * OFF_ROAD_CAP (see below).
 */
export function stepCar(
  car: Car,
  controls: Controls,
  dtMs: number,
  surface: Surface,
): Car {
  const dt = safeDtSeconds(dtMs);
  let speed: number;
  if (controls.brake) speed = brake(car.speed, dt);
  else if (controls.throttle) speed = accelerate(car.speed, dt);
  else speed = coast(car.speed, dt);
  // Off the road, forward speed is clamped to the cap in the same step, so a
  // fast car drops to the cap at once and throttle cannot exceed it. Reverse
  // is already limited to REVERSE_SPEED (20), below the cap.
  if (!surface.onRoad && speed > OFF_ROAD_CAP) speed = OFF_ROAD_CAP;

  const turn = steerDegrees(controls, speed, dt);
  const heading = turn === 0 ? car.headingDegrees : normaliseHeading(car.headingDegrees + turn);

  const rad = (heading * Math.PI) / 180;
  return {
    x: car.x + Math.cos(rad) * speed * dt,
    y: car.y + Math.sin(rad) * speed * dt,
    headingDegrees: heading,
    speed,
  };
}
