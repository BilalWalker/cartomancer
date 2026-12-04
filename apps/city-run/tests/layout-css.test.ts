import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const css = readFileSync(new URL("../src/styles.css", import.meta.url), "utf8");

/** The text of the first rule block that starts with `selector`, or "". */
function rule(source: string, selector: string): string {
  const start = source.indexOf(selector + " {");
  if (start < 0) return "";
  return source.slice(start, source.indexOf("}", start) + 1);
}

describe("desktop layout", () => {
  const desktop = css.slice(css.indexOf("@media (min-width: 1024px)"));

  it("makes the page as high as the window, with a 100vh fallback", () => {
    const game = rule(desktop, "  #game");
    expect(game).toMatch(/height:\s*100vh;\s*height:\s*100dvh/);
    expect(game).toMatch(/overflow:\s*hidden/);
  });

  it("lets the main view take the remaining height", () => {
    const view = rule(desktop, "  #main-view-section");
    expect(view).toMatch(/align-self:\s*stretch/);
    expect(view).toMatch(/height:\s*auto/);
  });
});

describe("help wording by pointer", () => {
  it("shows the keyboard wording for a fine hovering pointer, the touch wording for a coarse one", () => {
    expect(css).toMatch(/@media \(hover: hover\) and \(pointer: fine\) \{\s*\.help-keyboard \{\s*display: block/);
    expect(css).toMatch(/@media \(pointer: coarse\) \{\s*\.help-keyboard \{\s*display: none/);
    expect(css).toMatch(/\.help-touch \{\s*display: none/);
  });
});

describe("small phone layout", () => {
  const phone = css.slice(css.indexOf("@media (max-width: 480px)"));

  it("has a phone rule that shortens the main view so the touch buttons fit", () => {
    expect(css).toContain("@media (max-width: 480px)");
    expect(rule(phone, "  #main-view-section")).toMatch(/height:\s*min\(\d+vh/);
  });

  it("lays the driving buttons over the bottom of the main view", () => {
    const slot = rule(css, "#touch-controls-slot");
    expect(slot).toMatch(/position:\s*absolute/);
    expect(slot).toMatch(/bottom:\s*\d+px/);
    expect(slot).toMatch(/pointer-events:\s*none/);
  });

  it("draws the minimap frame round, like the view inside it", () => {
    expect(rule(css, "#minimap")).toMatch(/border-radius:\s*50%/);
  });
});

describe("HUD above the view below the desktop layout", () => {
  const small = css.slice(css.indexOf("@media (max-width: 1023px)"), css.indexOf("@media (min-width: 1024px)"));

  it("places the HUD above the view with grid areas, and sets no CSS order", () => {
    expect(small).toMatch(/grid-template-areas:\s*"title"\s*"hud"\s*"view"\s*"controls"\s*"help"/);
    expect(rule(small, "  #hud")).toMatch(/grid-area:\s*hud/);
    expect(rule(small, "  #main-view-section")).toMatch(/grid-area:\s*view/);
    expect(css).not.toMatch(/[;{\s]order\s*:/);
  });

  it("makes the guidance the headline, with a bar in the route colour on the panel", () => {
    // The rules at the start of a line are the general ones, not those of a media block.
    expect(rule(css, "\n#hud")).toMatch(/border-left:\s*6px solid var\(--hud-thread\)/);
    expect(rule(css, "\n#hud-guidance")).toMatch(/font-size:\s*1\.25rem/);
    expect(rule(css, "\n#hud-guidance")).toMatch(/font-weight:\s*bold/);
  });

  it("keeps the message row two lines high, so nothing under it moves", () => {
    expect(rule(css, "\n#hud-message")).toMatch(/min-height:\s*calc\(2\.8em/);
  });

  it("uses digits of one width for the figures", () => {
    expect(css).toMatch(/#hud-speed \{\s*min-height: 1\.4em;\s*color: var\(--hud-text-muted\);\s*font-size: 0\.875rem;\s*font-variant-numeric: tabular-nums/);
  });
});

