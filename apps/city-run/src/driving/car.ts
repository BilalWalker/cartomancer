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

/** Where the car is. Used by the off-road cap (not applied yet). */
export interface Surface {
  readonly onRoad: boolean;
}

export const TOP_SPEED = 60;
export const REVERSE_SPEED = 20;
export const ACCELERATION = 40;
export const BRAKE_DECEL = 120;
export const COAST_DECEL = 20;
/** Degrees per second at full steering (used from the steering task on). */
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

/**
 * Advance the car by `dtMs` milliseconds. Pure. A non-finite or negative
 * `dtMs` counts as 0. If throttle and brake are both held, brake wins.
 *
 * Only the speed model is done. `surface` is accepted but ignored for now
 * (off-road cap comes later), and steering is not applied yet.
 */
export function stepCar(
  car: Car,
  controls: Controls,
  dtMs: number,
  _surface: Surface,
): Car {
  const dt = safeDtSeconds(dtMs);
  let speed: number;
  if (controls.brake) speed = brake(car.speed, dt);
  else if (controls.throttle) speed = accelerate(car.speed, dt);
  else speed = coast(car.speed, dt);

  const rad = (car.headingDegrees * Math.PI) / 180;
  return {
    x: car.x + Math.cos(rad) * speed * dt,
    y: car.y + Math.sin(rad) * speed * dt,
    headingDegrees: car.headingDegrees,
    speed,
  };
}
