// On arrival the status line says what can be done next, and a "Pick another
// room" button leads back to the destination search field. The guidance
// block says the arrival itself, so the status line does not repeat it.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import type { ChooserDocument, ChooserNode } from "../src/chooser/chooser-view.js";
import { wireChoosing } from "../src/choosing-page.js";
import type { ChoosingPage } from "../src/choosing-page.js";
import { Game } from "../src/game.js";
import { wireGuidance } from "../src/guidance-page.js";
import * as voice from "../src/voice.js";
import { FakeNode } from "./chooser-fake.js";

const clinicText = readFileSync(new URL("../maps/clinic.map.json", import.meta.url), "utf8");

function setup() {
  const game = new Game({ mapText: clinicText });
  game.start(0);
  const made: FakeNode[] = [];
  const field = new FakeNode("input");
  const doc: ChooserDocument = {
    createElement: (tag) => {
      const node = new FakeNode(tag);
      made.push(node);
      return node;
    },
    getElementById: (id) => (id === "chooser-destination-input" ? field : null),
  };
  const liveRegion = { textContent: "" as string | null };
  const arrivals: boolean[] = [];
  const holder: { page?: ChoosingPage } = {};
  const guidance = wireGuidance({
    game,
    container: { textContent: "" },
    onArrival: (arrived) => {
      arrivals.push(arrived);
      holder.page?.setArrived(arrived);
    },
  });
  const page = wireChoosing({
    doc,
    game,
    choosers: new FakeNode("section") as ChooserNode,
    stepList: new FakeNode("ol") as ChooserNode,
    liveRegion,
    arrivalActions: new FakeNode("div") as ChooserNode,
    nowMs: () => 100,
    guidance,
  });
  holder.page = page;
  const pickAnother = made.find((node) => node.id === "pick-another")!;
  return { game, guidance, page, liveRegion, arrivals, pickAnother, field };
}

function walkRoute(game: Game): number {
  const engine = game.getEngine()!;
  let t = 200;
  for (const part of [...engine.getRoute()!.parts]) {
    const dx = part.end.x - part.start.x;
    const dy = part.end.y - part.start.y;
    const count = Math.max(1, Math.ceil(Math.hypot(dx, dy) / 2));
    const heading = (Math.atan2(dy, dx) * 180) / Math.PI;
    for (let i = 1; i <= count; i += 1) {
      engine.feedPosition(
        { x: part.start.x + (dx * i) / count, y: part.start.y + (dy * i) / count, headingDegrees: heading },
        (t += 50),
      );
    }
  }
  return t;
}

describe("after arrival", () => {
  it("hides the button and says nothing before arrival", () => {
    const s = setup();
    s.page.show(s.game.chooseDestination("pharmacy"));
    expect(s.pickAnother.hidden).toBe(true);
    expect(s.arrivals).toEqual([]);
    expect(s.liveRegion.textContent).toContain("Heading to Pharmacy.");
  });

  it("puts the next thing to do in the status line, once, and shows the button", () => {
    const s = setup();
    s.page.show(s.game.chooseDestination("pharmacy"));
    const t = walkRoute(s.game);
    s.page.show(s.game.frame(t + 50));
    s.guidance.refresh();
    s.guidance.refresh();
    expect(s.arrivals).toEqual([true]);
    expect(s.liveRegion.textContent).toBe(voice.arrivedNext());
    expect(s.liveRegion.textContent).not.toContain("You have arrived");
    expect(s.pickAnother.hidden).toBe(false);
    expect(s.pickAnother.textContent).toBe(voice.pickAnotherLabel());
  });

  it("the button puts the focus in the destination search field", () => {
    const s = setup();
    s.pickAnother.fire("click");
    expect(s.field.focused).toBe(1);
  });

  it("hides the button again when a new destination is chosen", () => {
    const s = setup();
    s.page.show(s.game.chooseDestination("pharmacy"));
    const t = walkRoute(s.game);
    s.page.show(s.game.frame(t + 50));
    s.page.show(s.game.chooseDestination("radiology"));
    expect(s.arrivals).toEqual([true, false]);
    expect(s.pickAnother.hidden).toBe(true);
    expect(s.liveRegion.textContent).toContain("Heading to Radiology.");
  });
});
