import type { Route } from "@kit/index.js";
import { describe, expect, it } from "vitest";

import { autopilotControls, LOOK_AHEAD } from "../src/autopilot";
import { stepCar } from "../src/driving/car";
import type { Car } from "../src/driving/car";
import { NO_CONTROLS } from "../src/input/controls";

function straightRoute(length: number): Route {
  return {
    parts: [
      { roadId: "r", direction: "forward", start: { x: 0, y: 0 }, end: { x: length, y: 0 } },
    ],
    lengthWorldUnits: length,
    destination: { point: { x: length, y: 0 } },
  };
}

function car(headingDegrees: number, speed = 10): Car {
  return { x: 0, y: 0, headingDegrees, speed };
}

describe("autopilotControls", () => {
  const route = straightRoute(200);

  it("steers right when the aim point is clockwise of the heading", () => {
    const c = autopilotControls(car(330), route);
    expect(c.right).toBe(true);
    expect(c.left).toBe(false);
  });

  it("steers left when the aim point is counter-clockwise of the heading", () => {
    const c = autopilotControls(car(30), route);
    expect(c.left).toBe(true);
    expect(c.right).toBe(false);
  });

  it("does not steer for a small error", () => {
    const c = autopilotControls(car(2), route);
    expect(c.left).toBe(false);
    expect(c.right).toBe(false);
  });

  it("takes the short way round across the 0/360 border", () => {
    expect(autopilotControls(car(350), route).right).toBe(true);
  });

  it("does not throttle and brakes when the error is big and the car is fast", () => {
    const c = autopilotControls(car(120, 40), route);
    expect(c.throttle).toBe(false);
    expect(c.brake).toBe(true);
  });

  it("gives throttle when pointing at the aim point on a straight route", () => {
    const c = autopilotControls(car(0, 10), route);
    expect(c.throttle).toBe(true);
    expect(c.brake).toBe(false);
  });

  it("gives no controls without a route", () => {
    expect(autopilotControls(car(0), undefined)).toEqual(NO_CONTROLS);
  });

  it("gives no controls for an empty route", () => {
    const empty: Route = { parts: [], lengthWorldUnits: 0, destination: { point: { x: 0, y: 0 } } };
    expect(autopilotControls(car(0), empty)).toEqual(NO_CONTROLS);
  });

  it("aims at the route end when the rest is shorter than the look-ahead", () => {
    const short = straightRoute(LOOK_AHEAD / 5);
    const c = autopilotControls({ x: 0, y: 0, headingDegrees: 90, speed: 0 }, short);
    expect(c.left).toBe(true);
  });

  it("drives a straight single-segment route to its end", () => {
    const length = 300;
    const r = straightRoute(length);
    let state: Car = { x: 0, y: 5, headingDegrees: 20, speed: 0 };
    for (let i = 0; i < 60 * 60 && state.x < length - 5; i++) {
      state = stepCar(state, autopilotControls(state, r), 1000 / 60, { onRoad: true });
    }
    expect(state.x).toBeGreaterThanOrEqual(length - 5);
    expect(Math.abs(state.y)).toBeLessThan(5);
  });
});
