// Each Room list is one stop of the Tab key. Inside it the arrow keys, Home
// and End move the focus; Enter or Space on a row picks it as before.
import { describe, expect, it } from "vitest";

import * as voice from "../src/voice.js";
import { build } from "./chooser-fake.js";

const stops = (c: ReturnType<typeof build>): Array<string | undefined> =>
  c.buttons().map((b) => b.attributes.get("tabindex"));

describe("keys in a Room list", () => {
  it("names the list", () => {
    const c = build();
    expect(c.container.find("ul")[0]!.attributes.get("aria-label")).toBe(voice.chooserListLabel("destination"));
  });

  it("lets only the first row take the Tab before any choice", () => {
    expect(stops(build())).toEqual(["0", "-1", "-1", "-1"]);
  });

  it("lets the chosen row take the Tab", () => {
    const c = build();
    c.view.setChosen("r3");
    expect(stops(c)).toEqual(["-1", "-1", "0", "-1"]);
  });

  it("moves the focus with the arrow keys and stops at the ends", () => {
    const c = build();
    const down = c.key(c.buttons()[0]!, "ArrowDown");
    expect(down.prevented).toBe(true);
    expect(c.buttons()[1]!.focused).toBe(1);
    expect(stops(c)).toEqual(["-1", "0", "-1", "-1"]);
    c.key(c.buttons()[1]!, "ArrowUp");
    c.key(c.buttons()[0]!, "ArrowUp");
    expect(c.buttons()[0]!.focused).toBe(2);
    expect(stops(c)).toEqual(["0", "-1", "-1", "-1"]);
  });

  it("goes to the last and the first row with End and Home", () => {
    const c = build();
    c.key(c.buttons()[0]!, "End");
    expect(c.buttons()[3]!.focused).toBe(1);
    c.key(c.buttons()[3]!, "ArrowDown");
    expect(c.buttons()[3]!.focused).toBe(2);
    c.key(c.buttons()[3]!, "Home");
    expect(c.buttons()[0]!.focused).toBe(1);
  });

  it("moving the focus picks nothing; other keys are left alone", () => {
    const c = build();
    c.key(c.buttons()[0]!, "ArrowDown");
    expect(c.chosen).toEqual([]);
    expect(c.key(c.buttons()[1]!, "a").prevented).toBe(false);
    expect(c.key(c.buttons()[1]!, "Enter").prevented).toBe(false);
  });

  it("keeps one Tab stop in a narrowed list", () => {
    const c = build();
    c.view.setChosen("r4");
    c.type("room");
    expect(stops(c)).toEqual(["0", "-1"]);
    c.type("");
    expect(stops(c)).toEqual(["-1", "-1", "-1", "0"]);
  });

  it("says once how the keys work", () => {
    expect(voice.listKeysHelp()).toContain("arrow keys");
    expect(voice.listKeysHelp()).toContain("Tab leaves the list");
  });
});
