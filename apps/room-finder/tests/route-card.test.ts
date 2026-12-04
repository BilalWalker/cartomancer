// The route card: the guidance block in two parts, the status line beside
// it, and the head of the card at the bottom of a one-column window.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

import { Game } from "../src/game.js";
import { wireGuidance } from "../src/guidance-page.js";
import * as voice from "../src/voice.js";

const read = (path: string): string => readFileSync(fileURLToPath(new URL(path, import.meta.url)), "utf8");
const clinicText = read("../maps/clinic.map.json");
const html = read("../index.html");
const css = read("../src/styles.css");
const squash = (text: string): string => text.replace(/\s+/g, "");

function setup() {
  const game = new Game({ mapText: clinicText });
  game.start(0);
  const container = { textContent: "untouched" as string | null };
  const now = { textContent: "" as string | null };
  const left = { textContent: "" as string | null };
  const guidance = wireGuidance({ game, container, parts: { now, left } });
  const whole = (): string => `${now.textContent ?? ""}${left.textContent ?? ""}`;
  return { game, container, now, left, guidance, whole };
}

describe("guidance in two parts", () => {
  it("writes the next instruction and the distance left apart, and together the same sentence as before", () => {
    const s = setup();
    s.game.chooseDestination("pharmacy");
    s.guidance.refresh();
    const plain = { textContent: "" as string | null };
    wireGuidance({ game: s.game, container: plain }).refresh();
    expect(s.whole()).toBe(plain.textContent);
    expect(s.now.textContent).toBe(`${s.game.getGuidanceSentence()}.`);
    expect(s.left.textContent).toBe(` ${voice.distanceLeftLine(Math.round(s.game.getDistanceLeft()!))}`);
    // The container itself is not overwritten: it holds the two parts.
    expect(s.container.textContent).toBe("untouched");
  });

  it("with no route writes the sentence alone and no distance", () => {
    const s = setup();
    s.guidance.refresh();
    expect(s.now.textContent).toBe(s.game.getGuidanceSentence());
    expect(s.left.textContent).toBe("");
  });

  it("at arrival writes the arrival line alone", () => {
    const s = setup();
    const game = { getGuidanceSentence: () => "x", getDistanceLeft: () => 0, getArrivalName: () => "Pharmacy" };
    const now = { textContent: "" as string | null };
    const left = { textContent: "" as string | null };
    wireGuidance({ game, container: s.container, parts: { now, left } }).refresh();
    expect(now.textContent).toBe(voice.arrived("Pharmacy"));
    expect(left.textContent).toBe("");
  });

  it("reports a change only when the text changes", () => {
    const s = setup();
    expect(s.guidance.refresh()).toBe(true);
    expect(s.guidance.refresh()).toBe(false);
  });
});

describe("route card in the page", () => {
  it("holds the guidance block, then the status line, then the actions, in the head of the card", () => {
    const head = /<div id="route-head">([\s\S]*?)<\/div>\s*<section id="step-list-region">/.exec(html)?.[1] ?? "";
    const order = ['id="guidance"', 'id="live-region"', 'id="arrival-actions"'].map((id) => head.indexOf(id));
    for (const position of order) expect(position).toBeGreaterThanOrEqual(0);
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(html.match(/id="live-region"/g)?.length).toBe(1);
  });

  it("draws head and steps as one panel with a bar in the route colour", () => {
    const rule = squash(/#route-head,\s*#step-list-region\s*\{([^}]*)\}/.exec(css)?.[1] ?? "");
    expect(rule).toContain("background:var(--page-panel)");
    expect(rule).toContain("border-left:6pxsolidvar(--page-thread)");
  });

  it("keeps the head at the bottom of a one-column window", () => {
    // The style sheet has more than one block for one column; one of them holds the rule.
    const blocks = css
      .split("@media (max-width: 899px) {")
      .slice(1)
      .map((rest) => squash(rest.slice(0, rest.indexOf("\n}\n"))));
    expect(blocks.length).toBeGreaterThan(0);
    expect(blocks.some((block) => /#route-head\{position:sticky;bottom:0;/.test(block))).toBe(true);
  });

  it("shows the walk button as off, not hidden, when there is nothing to walk", () => {
    const rule = squash(/#walk-route\[aria-disabled="true"\]\s*\{([^}]*)\}/.exec(css)?.[1] ?? "");
    expect(rule).toContain("color:var(--page-text-muted)");
    expect(rule).not.toContain("display:none");
  });
});
