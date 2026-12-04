// The look of the controls, read from the style sheet: three button levels,
// light list rows with a marked chosen row, and no CSS motion. Sizes on the
// real page are measured by the browser checks.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

import { palette } from "../src/palette.js";

const css = readFileSync(fileURLToPath(new URL("../src/styles.css", import.meta.url)), "utf8");

/** The declarations of the first rule whose selector list is exactly `selector`. */
function rule(selector: string): string {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s+");
  const match = new RegExp(`(?:^|\\})\\s*${escaped}\\s*\\{([^}]*)\\}`, "m").exec(css);
  return (match?.[1] ?? "").replace(/\s+/g, "");
}

describe("button levels", () => {
  it("draws a plain button outlined: panel fill, button colour for border and text", () => {
    const body = rule("button");
    expect(body).toContain("color:var(--page-button)");
    expect(body).toContain("background:var(--page-panel)");
    expect(body).toContain("border:1.5pxsolidvar(--page-button)");
  });

  it("draws exactly one button solid: walk the route", () => {
    const solid = [...css.matchAll(/([^{}]+)\{[^}]*background:\s*var\(--page-button\)/g)].map((m) => m[1]!.trim());
    expect(solid).toEqual(["#walk-route"]);
    expect(rule("#walk-route")).toContain("color:var(--page-button-text)");
  });

  it("draws clear route as quiet text with an underline", () => {
    const body = rule("#clear-route");
    expect(body).toContain("text-decoration:underline");
    expect(body).toContain("background:none");
    expect(body).toContain("border-color:transparent");
  });
});

describe("list rows", () => {
  it("are light, with a hairline between them", () => {
    const body = rule("#choosers li button");
    expect(body).toContain("color:var(--page-text)");
    expect(body).toContain("background:var(--page-panel)");
    expect(body).toContain("border-bottom:1pxsolidvar(--page-hairline)");
    expect(body).toContain("min-height:var(--row-height)");
  });

  it("mark the chosen row by a bar in the route colour, weight and a tick, not by colour alone", () => {
    const body = rule('#choosers li button[aria-pressed="true"]');
    expect(body).toContain("font-weight:bold");
    expect(body).toContain("box-shadow:inset5px00var(--page-thread)");
    expect(rule('#choosers li button[aria-pressed="true"]::after')).toMatch(/content:"\\2713"/);
    expect(palette.page.thread).toBe(palette.colors.routeLine);
  });

  it("give the two help lines the same room, so the two fields line up", () => {
    expect(rule("#chooser-start-help, #chooser-destination-help")).toContain("min-height:3em");
  });
});

describe("motion", () => {
  it("has no CSS transition and no CSS animation: only the plan moves", () => {
    expect(css).not.toMatch(/transition|animation|@keyframes/);
  });
});
