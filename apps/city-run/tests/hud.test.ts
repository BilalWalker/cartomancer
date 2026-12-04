import { describe, expect, it } from "vitest";

import type { FrameSummary } from "../src/game.js";
import { Hud, hudElementsFrom } from "../src/ui/hud.js";
import type { ElementLike } from "../src/ui/hud.js";
import { ELEMENT_IDS } from "../src/ui/ids.js";
import { hudDestination, hudDistanceLeft, noWay, rerouteNotice, hudSpeed, hudTime } from "../src/voice.js";

const REROUTE_NOTICE = rerouteNotice();

class Stub implements ElementLike {
  writes = 0;
  attrs = new Map<string, string>();
  private text: string | null = "";
  get textContent(): string | null {
    return this.text;
  }
  set textContent(v: string | null) {
    this.writes++;
    this.text = v;
  }
  setAttribute(n: string, v: string): void {
    this.attrs.set(n, v);
  }
  removeAttribute(n: string): void {
    this.attrs.delete(n);
  }
}

function setup() {
  const els = {
    guidance: new Stub(),
    destination: new Stub(),
    distance: new Stub(),
    timer: new Stub(),
    speed: new Stub(),
    message: new Stub(),
  };
  return { els, hud: new Hud(els) };
}

function summary(over: Partial<FrameSummary> = {}): FrameSummary {
  return {
    phase: "driving",
    car: { x: 0, y: 0, headingDegrees: 0, speed: 0 },
    elapsedMs: 12300,
    distanceUnits: 0,
    speed: 7.4,
    guidanceSentence: "Turn left in 40 m.",
    distanceLeft: 123,
    destinationName: "Bank",
    rerouted: false,
    ...over,
  };
}

describe("Hud", () => {
  it("writes everything on the first update", () => {
    const { els, hud } = setup();
    hud.update(summary(), 16);
    expect(els.guidance.textContent).toBe("Turn left in 40 m.");
    expect(els.destination.textContent).toBe(hudDestination("Bank"));
    expect(els.distance.textContent).toBe(hudDistanceLeft("123 m"));
    // Since the look round the two figures carry their labels.
    expect(els.timer.textContent).toBe(hudTime("0:12.3"));
    expect(els.timer.textContent).toBe("Time: 0:12.3");
    expect(els.speed.textContent).toBe(hudSpeed("7 m/s"));
    expect(els.speed.textContent).toBe("Speed: 7 m/s");
  });

  it("shows no distance left and no speed once arrived, and keeps the time", () => {
    const { els, hud } = setup();
    hud.update(summary(), 16);
    hud.update(summary({ phase: "arrived", distanceLeft: 0, speed: 24 }), 16);
    expect(els.distance.textContent).toBe("");
    expect(els.speed.textContent).toBe("");
    expect(els.timer.textContent).toBe(hudTime("0:12.3"));
    expect(els.destination.textContent).toBe(hudDestination("Bank"));
    hud.update(summary(), 16);
    expect(els.distance.textContent).toBe(hudDistanceLeft("123 m"));
    expect(els.speed.textContent).toBe(hudSpeed("7 m/s"));
  });

  it("writes the live region only when the sentence changes", () => {
    const { els, hud } = setup();
    hud.update(summary(), 16);
    hud.update(summary(), 16);
    expect(els.guidance.writes).toBe(1);
    hud.update(summary({ guidanceSentence: "Turn right." }), 16);
    expect(els.guidance.writes).toBe(2);
    expect(els.guidance.textContent).toBe("Turn right.");
  });

  it("clears the distance when it is undefined", () => {
    const { els, hud } = setup();
    hud.update(summary(), 16);
    hud.update(summary({ distanceLeft: undefined, destinationName: undefined }), 16);
    expect(els.distance.textContent).toBe("");
    expect(els.destination.textContent).toBe("");
  });

  it("shows the reroute notice for 4000 ms of game time", () => {
    const { els, hud } = setup();
    hud.update(summary({ rerouted: true }), 0);
    expect(els.message.textContent).toBe(REROUTE_NOTICE);
    for (let i = 0; i < 3; i++) hud.update(summary(), 1000);
    expect(els.message.textContent).toBe(REROUTE_NOTICE);
    hud.update(summary(), 1000);
    expect(els.message.textContent).toBe("");
  });

  it("restarts the timer on a new notice without rewriting the same text", () => {
    const { els, hud } = setup();
    hud.showNotice("A");
    hud.update(summary(), 3000);
    hud.showNotice("A");
    expect(els.message.writes).toBe(1);
    hud.update(summary(), 3000);
    expect(els.message.textContent).toBe("A");
    hud.showNotice("B");
    expect(els.message.textContent).toBe("B");
    hud.update(summary(), 4000);
    expect(els.message.textContent).toBe("");
  });

  it("keeps an error until cleared and marks it", () => {
    const { els, hud } = setup();
    hud.showError("Map failed.");
    hud.update(summary(), 10000);
    expect(els.message.textContent).toBe("Map failed.");
    expect(els.message.attrs.get("data-kind")).toBe("error");
    hud.clearMessage();
    expect(els.message.textContent).toBe("");
    expect(els.message.attrs.has("data-kind")).toBe(false);
  });

  it("takes away the one error it is asked to, and no other", () => {
    const { els, hud } = setup();
    hud.showError("A view would not start.");
    hud.clearError("Map failed.");
    expect(els.message.textContent).toBe("A view would not start.");
    hud.clearError("A view would not start.");
    expect(els.message.textContent).toBe("");
    expect(els.message.attrs.has("data-kind")).toBe(false);
  });

  it("shows summary.message while set and clears it when unset", () => {
    const { els, hud } = setup();
    hud.update(summary({ message: "No way." }), 10000);
    hud.update(summary({ message: "No way." }), 10000);
    expect(els.message.textContent).toBe(noWay("other", "No way."));
    expect(els.message.textContent).toContain("No way.");
    expect(els.message.writes).toBe(1);
    hud.update(summary(), 16);
    expect(els.message.textContent).toBe("");
  });

  it("passes the classified cause to the no-way line", () => {
    const { els } = setup();
    const seen: string[] = [];
    const hud = new Hud(els, (reason) => {
      seen.push(reason);
      return "lake";
    });
    const cut = summary({ message: "Cut.", messageReason: "blocked-roads-cut-the-way" });
    hud.update(cut, 16);
    hud.update(cut, 16);
    expect(els.message.textContent).toBe(noWay("lake", "Cut."));
    expect(seen).toEqual(["blocked-roads-cut-the-way"]);
  });

  it("does not name the lake when the summary has no reason", () => {
    const { els, hud } = setup();
    hud.update(summary({ message: "No way." }), 16);
    expect(els.message.textContent).not.toContain("lake");
  });
});

describe("hudElementsFrom", () => {
  it("resolves the ids", () => {
    const seen: string[] = [];
    const doc = {
      getElementById(id: string) {
        seen.push(id);
        return new Stub();
      },
    };
    hudElementsFrom(doc);
    expect(seen).toContain(ELEMENT_IDS.hudGuidance);
    expect(seen).toContain(ELEMENT_IDS.hudMessage);
    expect(seen).toHaveLength(6);
  });

  it("throws naming a missing id", () => {
    const doc = {
      getElementById: (id: string) => (id === ELEMENT_IDS.hudSpeed ? null : new Stub()),
    };
    expect(() => hudElementsFrom(doc)).toThrow(/hud-speed/);
  });
});
