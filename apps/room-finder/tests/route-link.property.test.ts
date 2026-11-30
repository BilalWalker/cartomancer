import fc from "fast-check";
import { describe, it } from "vitest";

import { buildRouteLink, parseRouteLink } from "../src/link/route-link.js";

// Property 9: Route_Link round trip.
// **Validates: Requirements 8.7**
// Property 10: Route_Link parsing never throws.
// **Validates: Requirements 8.8**

const awkward = fc.constantFrom("a&b", "c=d", " ", "#", "%", "%41", "+", "é", "日本", "a b+c", "?x=1", "/", "😀");
const idArb = fc
  .oneof(fc.fullUnicodeString({ minLength: 1, maxLength: 12 }), awkward)
  .filter((s) => s.length > 0);
const originArb = fc.constantFrom("", "https://x.example/app/", "http://localhost:5173/");

describe("Property 9: Route_Link round trip", () => {
  it("parsing the fragment of a built link returns the same pair", () => {
    fc.assert(
      fc.property(originArb, idArb, idArb, (origin, from, to) => {
        const link = buildRouteLink(origin, from, to);
        const parsed = parseRouteLink(link.slice(link.indexOf("#")));
        return "from" in parsed && parsed.from === from && parsed.to === to;
      }),
      { numRuns: 200 },
    );
  });
});

describe("Property 10: Route_Link parsing never throws", () => {
  it("returns a pair or a plain error for any text", () => {
    const textArb = fc.oneof(
      fc.string({ maxLength: 40 }),
      fc.string16bits({ maxLength: 40 }),
      fc.constantFrom("", "#", "#from=&to=", "%", "%E0%A4%A", "#from=%&to=%ZZ"),
    );
    fc.assert(
      fc.property(textArb, (text) => {
        const result = parseRouteLink(text);
        if ("error" in result) return result.error.length > 0;
        return result.from.length > 0 && result.to.length > 0;
      }),
      { numRuns: 200 },
    );
  });
});
