import { describe, expect, it } from "vitest";
import type { Route, RoutePart } from "@kit/index.js";
import { buildSteps } from "../src/steps/step-builder.js";
import * as voice from "../src/voice.js";

function part(x1: number, y1: number, x2: number, y2: number): RoutePart {
  return { roadId: "r", direction: "forward", start: { x: x1, y: y1 }, end: { x: x2, y: y2 } };
}

function route(parts: RoutePart[]): Route {
  const lengthWorldUnits = parts.reduce(
    (sum, p) => sum + Math.hypot(p.end.x - p.start.x, p.end.y - p.start.y),
    0,
  );
  return { parts, lengthWorldUnits, destination: { placeId: "x" } };
}

describe("buildSteps", () => {
  it("says the last stretch in the arrival step, so the steps hold the whole walk", () => {
    const steps = buildSteps(route([part(0, 0, 18, 0), part(18, 0, 18, 11)]), "Radiology", { x: 15, y: 11 });
    expect(steps.map((step) => step.text)).toEqual([
      "Walk 18 m, then turn right.",
      "Walk 11 m. Radiology is on your right. You are there.",
    ]);
    // A straight route is one step, and it has its distance too.
    expect(buildSteps(route([part(0, 0, 30, 0)]), "Entrance").map((step) => step.text)).toEqual([
      "Walk 30 m. Entrance is ahead. You are there.",
    ]);
  });

  it("leaves out a last stretch that rounds to 0", () => {
    const steps = buildSteps(route([part(0, 0, 18, 0), part(18, 0, 18, 0.3)]), "Lab");
    expect(steps.at(-1)?.text).toBe(voice.stepArrival("Lab", "ahead"));
  });

  it("joins a straight corridor into one arrival step", () => {
    const steps = buildSteps(route([part(0, 0, 40, 0), part(40, 0, 100, 0), part(100, 0, 130, 4)]), "Room 9");
    expect(steps).toHaveLength(1);
    expect(steps[0]?.turn).toBeUndefined();
    expect(steps[0]?.distanceWorldUnits).toBeCloseTo(100 + Math.hypot(30, 4), 6);
    expect(steps[0]?.text).toBe(voice.stepArrival("Room 9", "ahead", "130 m"));
  });

  it("gives one turn step then the arrival step", () => {
    // Heading right, then down the screen: a right turn.
    const steps = buildSteps(route([part(0, 0, 50, 0), part(50, 0, 50, 30)]), "Lab");
    expect(steps).toHaveLength(2);
    expect(steps[0]).toEqual({ distanceWorldUnits: 50, turn: "right", text: voice.stepTurn("right", `50 ${voice.DISTANCE_UNIT_LABEL}`) });
    expect(steps[1]).toEqual({ distanceWorldUnits: 30, text: voice.stepArrival("Lab", "ahead", "30 m") });
  });

  it("names the side of the Room from the last stretch and the Room's position", () => {
    // Walking right (heading 0); the screen's y grows down, so a Room below is on the right.
    const walk = route([part(0, 0, 50, 0)]);
    expect(buildSteps(walk, "Lab", { x: 50, y: 10 }).at(-1)?.text).toBe(voice.stepArrival("Lab", "right", "50 m"));
    expect(buildSteps(walk, "Lab", { x: 50, y: -10 }).at(-1)?.text).toBe(voice.stepArrival("Lab", "left", "50 m"));
    expect(buildSteps(walk, "Lab", { x: 60, y: 0 }).at(-1)?.text).toBe(voice.stepArrival("Lab", "ahead", "50 m"));
    expect(buildSteps(walk, "Lab", { x: 50, y: 0 }).at(-1)?.text).toBe(voice.stepArrival("Lab", "ahead", "50 m"));
  });

  it("uses the last stretch, after a turn, for the side", () => {
    // Right turn, now heading down; a Room at lower x is on the right of a walker heading down.
    const bent = route([part(0, 0, 50, 0), part(50, 0, 50, 30)]);
    expect(buildSteps(bent, "Lab", { x: 40, y: 30 }).at(-1)?.text).toBe(voice.stepArrival("Lab", "right", "30 m"));
    expect(buildSteps(bent, "Lab", { x: 60, y: 30 }).at(-1)?.text).toBe(voice.stepArrival("Lab", "left", "30 m"));
  });

  it("gives a left turn for the opposite bend", () => {
    const steps = buildSteps(route([part(0, 0, 50, 0), part(50, 0, 50, -30)]), "Lab");
    expect(steps[0]?.turn).toBe("left");
  });

  it("gives a turn-back step when the route doubles back", () => {
    const steps = buildSteps(route([part(0, 0, 50, 0), part(50, 0, 20, 0)]), "Lab");
    expect(steps.map((s) => s.turn)).toEqual(["turn-back", undefined]);
    expect(steps[0]?.distanceWorldUnits).toBe(50);
    expect(steps[1]?.distanceWorldUnits).toBe(30);
  });

  it("gives the arrival step alone for a found route without parts", () => {
    expect(buildSteps(route([]), "Lab").map((s) => s.text)).toEqual(["Lab is ahead. You are there."]);
  });
});
