// Enter in a Chooser search field picks the first Room of the narrowed list,
// so a keyboard visitor types a few letters and presses Enter.
import { describe, expect, it } from "vitest";

import { build } from "./chooser-fake.js";

describe("Enter in the search field", () => {
  it("picks the only Room that matches", () => {
    const c = build();
    c.type("desk");
    const seen = c.key(c.input, "Enter");
    expect(c.chosen).toEqual(["r2"]);
    expect(c.view.getChosen()).toBe("r2");
    expect(seen.prevented).toBe(true);
  });

  it("picks the first Room when several match", () => {
    const c = build();
    c.type("room");
    c.key(c.input, "Enter");
    expect(c.chosen).toEqual(["r1"]);
  });

  it("does nothing when no Room matches, and keeps the earlier choice", () => {
    const c = build();
    c.buttons()[3]!.fire("click");
    c.type("zzz");
    const seen = c.key(c.input, "Enter");
    expect(c.chosen).toEqual(["r4"]);
    expect(c.view.getChosen()).toBe("r4");
    expect(seen.prevented).toBe(false);
  });

  it("leaves every other key alone", () => {
    const c = build();
    c.type("desk");
    expect(c.key(c.input, "a").prevented).toBe(false);
    expect(c.chosen).toEqual([]);
  });
});
