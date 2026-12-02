import { describe, expect, it } from "vitest";
import type { PlaceData } from "@kit/index.js";
import { pickNextPlace } from "../src/core/next-place.js";

const place = (id: string): PlaceData => ({ id, name: id, category: "place", x: 0, y: 0 });
const always = () => true;

describe("pickNextPlace", () => {
  it("returns the only place when nothing was reached yet", () => {
    const a = place("a");
    expect(
      pickNextPlace({ places: [a], currentPlaceId: undefined, canReach: always, rng: () => 0 }),
    ).toBe(a);
  });

  it("returns nothing when the only place is the one just reached", () => {
    expect(
      pickNextPlace({ places: [place("a")], currentPlaceId: "a", canReach: always, rng: () => 0 }),
    ).toBeUndefined();
  });

  it("picks the other of two places", () => {
    const a = place("a");
    const b = place("b");
    for (const rng of [() => 0, () => 0.99]) {
      expect(pickNextPlace({ places: [a, b], currentPlaceId: "a", canReach: always, rng })).toBe(b);
      expect(pickNextPlace({ places: [a, b], currentPlaceId: "b", canReach: always, rng })).toBe(a);
    }
  });

  it("returns nothing when no place is reachable", () => {
    expect(
      pickNextPlace({
        places: [place("a"), place("b")],
        currentPlaceId: "a",
        canReach: () => false,
        rng: () => 0.5,
      }),
    ).toBeUndefined();
  });

  it("never returns the place just reached, and skips unreachable ones", () => {
    const places = [place("a"), place("b"), place("c")];
    const result = pickNextPlace({
      places,
      currentPlaceId: "a",
      canReach: (p) => p.id !== "b",
      rng: () => 0,
    });
    expect(result?.id).toBe("c");
  });

  it("stays in range when rng returns 1", () => {
    const places = [place("a"), place("b")];
    expect(
      pickNextPlace({ places, currentPlaceId: undefined, canReach: always, rng: () => 1 })?.id,
    ).toBe("b");
  });
});
