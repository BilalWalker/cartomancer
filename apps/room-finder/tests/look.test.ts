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

describe("the look the four pages share", () => {
  const html = readFileSync(fileURLToPath(new URL("../index.html", import.meta.url)), "utf8");
  const SERIF = 'font-family:"IowanOldStyle","PalatinoLinotype",Palatino,"BookAntiqua",Georgia,serif';

  it("sets the names in a serif of the system: the heading, the next instruction, the name of the site", () => {
    for (const selector of ["h1", "#guidance-now", "#home-link"]) expect(rule(selector), selector).toContain(SERIF);
    expect(rule("body")).toContain("font-family:system-ui");
    expect(css).not.toMatch(/@font-face|url\(/);
  });

  it("writes labels in small spaced capitals: a field label, the title of the example routes, the title of the legend", () => {
    for (const selector of ["label", "#example-routes-title", "#kind-legend #kind-legend-title"]) {
      const body = rule(selector);
      expect(body, selector).toContain("text-transform:uppercase");
      expect(body, selector).toMatch(/letter-spacing:0\.\d+em/);
    }
  });

  it("puts the lists and the controls under the steps on plates: panel fill, a thin line, round corners", () => {
    const plate = rule("#choosers, #position-controls, #link-controls");
    expect(plate).toContain("background:var(--page-panel)");
    expect(plate).toContain("border:1pxsolidvar(--page-hairline)");
    expect(plate).toContain("border-radius:10px");
  });

  it("draws a line round the floor plan outside its box, double from 900 pixels", () => {
    const box = rule("#map-container");
    expect(box).toContain("box-shadow:0001pxvar(--page-text-muted)");
    expect(box).toContain("aspect-ratio:4/3");
    expect(css.replace(/\s+/g, "")).toContain(
      "@media(min-width:900px){#map-container{box-shadow:0001pxvar(--page-text-muted),0004pxvar(--page-panel),0005pxvar(--page-text-muted);}",
    );
  });

  it("draws the steps as numbered rings on a line, the ring of the step in use filled, and keeps the list a list", () => {
    expect(rule("#step-list")).toContain("list-style:none");
    expect(rule("#step-list")).toContain("counter-reset:step");
    expect(html).toContain('<ol id="step-list" role="list"></ol>');
    expect(rule("#step-list li")).toContain("counter-increment:step");
    const ring = rule("#step-list li::before");
    expect(ring).toContain("content:counter(step)");
    expect(ring).toContain("border-radius:50%");
    expect(ring).toContain("border:1.5pxsolidvar(--page-button)");
    const now = rule('#step-list li[data-step="now"]::before');
    expect(now).toContain("background:var(--page-thread)");
    expect(now).toContain("color:var(--page-button-text)");
    // The words of the mark still come from the page, after the step.
    expect(rule('#step-list li[data-step-mark]:not([data-step-mark=""])::after')).toContain("attr(data-step-mark)");
  });

  it("lays the four step buttons out two by two, in the order of the page", () => {
    const group = rule("#position-group");
    expect(group).toContain("display:grid");
    expect(group).toContain("grid-template-columns:repeat(2,minmax(0,1fr))");
    expect(css.replace(/\/\*[\s\S]*?\*\//g, "")).not.toMatch(/[;{\s]order\s*:/);
  });

  it("draws the mark of the site before the link back, with the route colour along its foot", () => {
    const mark = rule("#home-link::before");
    expect(mark).toContain("border-bottom:5pxsolidvar(--page-thread)");
    expect(mark).toContain("transform:rotate(-9deg)");
    expect(palette.page.thread).toBe(palette.colors.routeLine);
  });
});

describe("motion", () => {
  it("has no CSS transition and no CSS animation: only the plan moves", () => {
    expect(css).not.toMatch(/transition|animation|@keyframes/);
  });
});

describe("header and legend on a small screen", () => {
  const narrow = css
    .split("@media (max-width: 899px) {")
    .slice(1)
    .map((rest) => rest.slice(0, rest.indexOf("\n}\n")).replace(/\s+/g, ""))
    .join("");

  it("keeps the example routes in one row that scrolls inside itself", () => {
    expect(narrow).toMatch(/#example-routesul\{flex-wrap:nowrap;overflow-x:auto;/);
    expect(narrow).toMatch(/#example-routesa\{white-space:nowrap;\}/);
  });

  it("hides the title of the example routes from the eye only", () => {
    const title = /#example-routes-title\{([^}]*)\}/.exec(narrow)?.[1] ?? "";
    expect(title).toContain("clip:rect(0000)");
    expect(title).not.toContain("display:none");
  });

  it("drops the legend title and shrinks the squares under a coarse pointer", () => {
    const coarse = css.slice(css.indexOf("@media (pointer: coarse)")).replace(/\s+/g, "");
    expect(coarse).toContain("#kind-legend-title{display:none;}");
    expect(coarse).toContain(".kind-swatch{width:12px;height:12px;}");
  });

  it("puts the details on the heading row from 900 pixels", () => {
    const wide = css.slice(css.indexOf("@media (min-width: 900px)")).replace(/\s+/g, "");
    expect(wide).toContain("#page-title,#about-details{grid-row:1;grid-column:1;}");
  });
});

