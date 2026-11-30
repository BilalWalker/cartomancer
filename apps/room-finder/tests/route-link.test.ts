import { describe, expect, it } from "vitest";

import { buildRouteLink, parseRouteLink } from "../src/link/route-link.js";
import { routeLinkIncomplete } from "../src/voice.js";

describe("buildRouteLink", () => {
  it("puts both ids in the fragment", () => {
    expect(buildRouteLink("https://x.example/p/", "entrance", "room-214")).toBe(
      "https://x.example/p/#from=entrance&to=room-214",
    );
  });

  it("escapes awkward characters", () => {
    expect(buildRouteLink("o", "a&b", "c=d #e")).toBe("o#from=a%26b&to=c%3Dd%20%23e");
  });
});

describe("parseRouteLink", () => {
  it("parses with or without the leading #", () => {
    expect(parseRouteLink("#from=a&to=b")).toEqual({ from: "a", to: "b" });
    expect(parseRouteLink("from=a&to=b")).toEqual({ from: "a", to: "b" });
  });

  it("decodes escaped characters", () => {
    expect(parseRouteLink("#from=a%26b&to=c%3Dd%20%23e")).toEqual({ from: "a&b", to: "c=d #e" });
    expect(parseRouteLink("#from=a%2Bb&to=%C3%A9")).toEqual({ from: "a+b", to: "é" });
  });

  it("gives the plain error for malformed fragments", () => {
    for (const f of ["", "#", "#garbage", "#from", "#from=a", "#to=b", "#from&to", "&&&", "#%E0%A4%A"]) {
      expect(parseRouteLink(f)).toEqual({ error: routeLinkIncomplete() });
    }
  });

  it("gives the plain error for empty values", () => {
    expect(parseRouteLink("#from=&to=b")).toEqual({ error: routeLinkIncomplete() });
    expect(parseRouteLink("#from=a&to=")).toEqual({ error: routeLinkIncomplete() });
    expect(parseRouteLink("#from=&to=")).toEqual({ error: routeLinkIncomplete() });
  });
});
