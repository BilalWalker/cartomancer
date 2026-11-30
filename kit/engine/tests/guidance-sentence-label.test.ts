import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { Engine } from "../src/engine.js";
import { toSentence } from "../src/guidance-text";
import type { EngineError, EngineOptions, Guidance, NoWayResult } from "../src/types";

const nodes = [
  { id: "a", x: 0, y: 0 },
  { id: "c", x: 0, y: 50 },
];

function mapText(): string {
  return JSON.stringify({
    formatVersion: 1,
    nodes,
    roads: [{ id: "r1", fromNodeId: "a", toNodeId: "c", width: 6, kind: "main" }],
    places: [{ id: "p1", name: "Bank", category: "shop", x: 0, y: 50 }],
    blockedAreas: [],
    props: [],
    style: { colors: {}, lineStyles: {} },
  });
}

function engineWith(options?: Partial<EngineOptions>): Engine {
  const engine = new Engine(options);
  engine.loadMap(mapText());
  engine.feedPosition({ x: 0, y: 0, headingDegrees: 90 }, 0);
  engine.setDestination({ placeId: "p1" });
  return engine;
}

const num = fc.double({ min: 0, max: 100000, noNaN: true });
const label = fc.stringMatching(/^[A-Za-z]{1,8}$/);
const noWay = fc.option(
  fc.record({
    reason: fc.constant("separate-parts" as const),
    message: fc.constantFrom("The place is on a separate part of the map.", "No road."),
  }),
  { nil: undefined },
);
const anyGuidance = fc.oneof(
  fc.constant<Guidance>({ active: false }),
  num.map((d): Guidance => ({ active: true, arrived: true, distanceLeftWorldUnits: d })),
  fc
    .tuple(fc.constantFrom("left", "right", "turn-back" as const), num, num)
    .map(([turn, to, left]): Guidance => ({
      active: true,
      nextTurn: turn as "left" | "right" | "turn-back",
      distanceToTurnWorldUnits: to,
      distanceLeftWorldUnits: left,
    })),
  num.map((d): Guidance => ({ active: true, arrived: false, distanceLeftWorldUnits: d })),
);

// Feature: city-run, Property 20: Guidance sentence form (kit change K4)
// **Validates: Requirements 17.1, 17.2, 17.3**
describe("Property 20: guidance sentence form", () => {
  it("starts with a capital letter, with and without the label", () => {
    fc.assert(
      fc.property(anyGuidance, noWay, fc.option(label, { nil: undefined }), (g, n, unit) => {
        const result = n as NoWayResult | undefined;
        expect(toSentence(g, result, "Bank", unit)).toMatch(/^\p{Lu}/u);
        expect(toSentence(g, result)).toMatch(/^\p{Lu}/u);
      }),
      { numRuns: 200 },
    );
  });

  it("writes the label after each distance, and nothing without it", () => {
    const moving = anyGuidance.filter((g) => g.active && g.arrived !== true);
    fc.assert(
      fc.property(moving, label, (g, unit) => {
        const plain = toSentence(g);
        const numbers = plain.match(/\d+/g) ?? [];
        expect(numbers).toHaveLength(1);
        const labelled = toSentence(g, undefined, undefined, unit);
        expect(labelled).toBe(`${plain} ${unit}`);
        expect(plain).toMatch(/^(Turn (left|right|back) in|Go straight on for) \d+$/);
      }),
      { numRuns: 200 },
    );
  });
});

describe("toSentence with a distance unit label", () => {
  it("gives the examples", () => {
    const turn = { active: true, nextTurn: "right", distanceToTurnWorldUnits: 91.6, distanceLeftWorldUnits: 200 } as const;
    expect(toSentence(turn, undefined, undefined, "m")).toBe("Turn right in 92 m");
    const straight = { active: true, arrived: false, distanceLeftWorldUnits: 40 } as const;
    expect(toSentence(straight, undefined, undefined, "m")).toBe("Go straight on for 40 m");
    const back = { active: true, nextTurn: "turn-back", distanceToTurnWorldUnits: 12, distanceLeftWorldUnits: 20 } as const;
    expect(toSentence(back, undefined, undefined, "m")).toBe("Turn back in 12 m");
  });

  it("keeps the arrival and no-route sentences, with a capital and no label", () => {
    const arrived = { active: true, arrived: true, distanceLeftWorldUnits: 0 } as const;
    expect(toSentence(arrived, undefined, "Bank", "m")).toBe("You have arrived: Bank.");
    expect(toSentence({ active: false }, undefined, undefined, "m")).toBe("There is no route.");
  });
});

describe("Engine option distanceUnitLabel", () => {
  it("is not used by default", () => {
    expect(engineWith().getGuidanceSentence()).toBe("Go straight on for 50");
  });

  it("is used when given to the constructor", () => {
    expect(engineWith({ distanceUnitLabel: "m" }).getGuidanceSentence()).toBe("Go straight on for 50 m");
  });

  it("is used when given to configure, and stays when configure leaves it out", () => {
    const engine = engineWith();
    expect(engine.configure({ distanceUnitLabel: "m" })).toBeUndefined();
    expect(engine.getGuidanceSentence()).toBe("Go straight on for 50 m");
    expect(engine.configure({ distanceUnitLabel: undefined, rerouteMargin: 20 })).toBeUndefined();
    expect(engine.getGuidanceSentence()).toBe("Go straight on for 50 m");
  });

  const invalid: unknown[] = ["", "123456789", "a\nb", 5, null, {}, true];

  it("returns an error naming the option from configure and changes nothing", () => {
    for (const bad of invalid) {
      const engine = engineWith({ distanceUnitLabel: "km" });
      const error = engine.configure({ distanceUnitLabel: bad, rerouteMargin: 99 } as never);
      expect(error?.field).toBe("distanceUnitLabel");
      expect(error?.message).toContain("distanceUnitLabel");
      expect(engine.getGuidanceSentence()).toBe("Go straight on for 50 km");
    }
  });

  it("throws the same error from the constructor", () => {
    for (const bad of invalid) {
      let thrown: EngineError | undefined;
      try {
        new Engine({ distanceUnitLabel: bad } as never);
      } catch (error) {
        thrown = error as EngineError;
      }
      expect(thrown?.field).toBe("distanceUnitLabel");
      expect(thrown?.message).toContain("distanceUnitLabel");
    }
  });

  it("accepts any text of 1 to 8 characters without control characters", () => {
    fc.assert(
      fc.property(fc.string({ minLength: 1, maxLength: 8, unit: "grapheme-ascii" }), (text) => {
        const engine = new Engine();
        const control = /\p{Cc}/u.test(text);
        expect(engine.configure({ distanceUnitLabel: text }) === undefined).toBe(!control);
      }),
      { numRuns: 100 },
    );
  });
});
