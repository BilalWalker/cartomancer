// After a pick the search text is emptied and the whole list is back, with
// the chosen Room marked and inside the box of the list.
import { describe, expect, it } from "vitest";

import { build } from "./chooser-fake.js";

describe("the Chooser after a pick", () => {
  it("empties the search field and shows every Room again", () => {
    const c = build();
    c.type("desk");
    expect(c.buttons()).toHaveLength(1);
    c.buttons()[0]!.fire("click");
    expect(c.input.value).toBe("");
    expect(c.view.getQuery()).toBe("");
    expect(c.buttons().map((b) => b.attributes.get("data-room-id"))).toEqual(["r1", "r2", "r3", "r4"]);
    expect(c.buttons().map((b) => b.attributes.get("aria-pressed"))).toEqual(["false", "true", "false", "false"]);
    expect(c.chosen).toEqual(["r2"]);
  });

  it("moves the focus to the same Room in the whole list when a narrowed row was pressed", () => {
    const c = build();
    c.type("desk");
    c.buttons()[0]!.fire("click");
    expect(c.buttons()[1]!.focused).toBe(1);
  });

  it("leaves the focus in the search field after Enter", () => {
    const c = build();
    c.type("desk");
    c.key(c.input, "Enter");
    expect(c.input.value).toBe("");
    expect(c.buttons().every((b) => b.focused === 0)).toBe(true);
  });

  it("keeps the buttons, and so the focus, when the list was not narrowed", () => {
    const c = build();
    const before = c.buttons();
    before[2]!.fire("click");
    expect(c.buttons()[2]).toBe(before[2]);
    expect(before[2]!.focused).toBe(0);
  });

  it("hides the no-match line of an earlier search", () => {
    const c = build();
    c.type("zzz");
    c.type("desk");
    c.key(c.input, "Enter");
    const message = c.container.find("p").find((p) => p.id === "chooser-destination-message")!;
    expect(message.hidden).toBe(true);
  });

  it("scrolls the list, not the page, to a Room chosen elsewhere", () => {
    const c = build();
    const list = c.container.find("ul")[0]!;
    Object.assign(list, { clientHeight: 100, scrollTop: 0 });
    c.buttons().forEach((b, i) => Object.assign(b, { offsetTop: i * 60, offsetHeight: 50 }));
    c.view.setChosen("r4");
    // Row r4 spans 180 to 230; the box is 100 high.
    expect(list.scrollTop).toBe(130);
    c.view.setChosen("r1");
    expect(list.scrollTop).toBe(0);
  });
});
