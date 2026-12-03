import { describe, expect, it } from "vitest";

import { DEFAULT_MAP_ID, MAP_CHOICES, TOWN, mapFromQuery, searchWithMap } from "../src/map-choice.js";
import { PLANS } from "../src/maps/index.js";

describe("map choice", () => {
  it("offers the first town and every plan, each once, with a name", () => {
    expect(MAP_CHOICES.map((c) => c.id)).toEqual([TOWN.id, ...PLANS.map((p) => p.id)]);
    expect(new Set(MAP_CHOICES.map((c) => c.id)).size).toBe(MAP_CHOICES.length);
    expect(MAP_CHOICES.every((c) => c.name.length > 0)).toBe(true);
  });

  it("reads the map from the query", () => {
    for (const choice of MAP_CHOICES) {
      expect(mapFromQuery(`?map=${choice.id}`)).toBe(choice.id);
      expect(mapFromQuery(`?seed=4&map=${choice.id}&test`)).toBe(choice.id);
    }
  });

  it("falls back to the default for no map, an unknown one or a malformed one", () => {
    for (const search of ["", "?", "?seed=3", "?map=", "?map=atlantis", "?map=Town", "?xmap=town", "?map=town%20"]) {
      expect(mapFromQuery(search), search).toBe(DEFAULT_MAP_ID);
    }
  });

  it("writes the map into a query and keeps the other parts", () => {
    expect(searchWithMap("", "harbour")).toBe("?map=harbour");
    expect(searchWithMap("?seed=7&test", "harbour")).toBe("?seed=7&test&map=harbour");
    expect(searchWithMap("?map=town&seed=7", "harbour")).toBe("?seed=7&map=harbour");
    expect(mapFromQuery(searchWithMap("?map=town&seed=7", "harbour"))).toBe("harbour");
  });
});
