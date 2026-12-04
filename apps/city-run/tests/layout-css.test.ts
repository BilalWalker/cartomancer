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


describe("desktop: the view fills the window and the plates lie on it", () => {
  const desktop = css.slice(css.indexOf("@media (min-width: 1024px)"), css.indexOf("@media (prefers-reduced-motion"));

  it("lets the view take every column and every row under the title row", () => {
    expect(rule(desktop, "  #game")).toMatch(/grid-template-rows:\s*52px auto minmax\(0, 1fr\) auto 16px/);
    expect(rule(desktop, "  #game")).toMatch(/padding:\s*0;/);
    expect(rule(desktop, "  #main-view-section")).toMatch(/grid-area:\s*2 \/ 1 \/ -1 \/ -1/);
  });

  it("lays the HUD and the help on the view as plates with a line in the page colour round them", () => {
    const plates = /  #hud,\s*#help \{([^}]*)\}/.exec(desktop)?.[1] ?? "";
    expect(plates).toMatch(/z-index:\s*1/);
    expect(plates).toContain("box-shadow: 0 0 0 3px var(--hud-page)");
    expect(rule(desktop, "  #hud")).toMatch(/grid-area:\s*2 \/ 2/);
    expect(desktop).toMatch(/\n  #help \{[^}]*grid-area:\s*4 \/ 2/);
  });

  it("stands the controls in the title row, at its right end", () => {
    expect(rule(desktop, "  .page-head")).toMatch(/grid-area:\s*1 \/ 2 \/ 2 \/ 4/);
    expect(rule(desktop, "  #controls")).toMatch(/grid-area:\s*1 \/ 4/);
  });

  it("makes the next turn larger on the plate than in the small layout", () => {
    expect(rule(desktop, "  #hud-guidance")).toMatch(/font-size:\s*1\.75rem/);
  });
});

describe("the look the four pages share", () => {
  const SERIF = /font-family:\s*"Iowan Old Style", "Palatino Linotype", Palatino, "Book Antiqua", Georgia, serif/;

  it("sets the names and the figures in a serif of the system", () => {
    for (const selector of ["\n#hud-guidance", "\n#result-title", "\n#result-score", "\n.home-link", "\n#map-title"]) {
      expect(rule(css, selector), selector).toMatch(SERIF);
    }
    expect(css).toMatch(/\n\nbody \{[^}]*font-family:\s*system-ui/);
    expect(css).not.toMatch(/@font-face|url\(/);
  });

  it("writes labels in small spaced capitals: the name of the page, the heading of the help, the kicker of the card, the label of the chooser", () => {
    for (const selector of ["\n.page-title", "\n#help h2", "\n#result-kicker", "\n.map-choice span"]) {
      const body = rule(css, selector);
      expect(body, selector).toMatch(/text-transform:\s*uppercase/);
      expect(body, selector).toMatch(/letter-spacing:\s*0\.\d+em/);
      expect(body, selector).toMatch(/font-weight:\s*700/);
    }
  });

  it("draws a plain button outlined and three buttons solid in the amber: Map, Next run, Show whole city", () => {
    const plain = rule(css, "\nbutton");
    expect(plain).toContain("background: var(--hud-panel)");
    expect(plain).toContain("color: var(--hud-button)");
    expect(plain).toContain("border: 1.5px solid var(--hud-button)");
    const solid = [...css.matchAll(/([^{}]+)\{[^}]*background:\s*var\(--hud-accent\)/g)].map((m) => m[1]!.trim());
    expect(solid).toEqual(["#map-button,\n#next-run,\n#map-whole"]);
    expect(rule(css, "\n#map-button,\n#next-run,\n#map-whole")).toContain("color: var(--hud-accent-text)");
  });

  it("puts the link back first in the title row without a CSS order, with the mark of the site before it", () => {
    expect(rule(css, "\n.page-head")).toMatch(/flex-direction:\s*row-reverse/);
    expect(rule(css, "\n.page-head")).toMatch(/justify-content:\s*flex-end/);
    const mark = rule(css, "\n.home-link::before");
    expect(mark).toMatch(/transform:\s*rotate\(-9deg\)/);
    expect(mark).toMatch(/border-bottom:\s*5px solid/);
    expect(css).not.toMatch(/[;{\s]order\s*:/);
  });

  it("draws the minimap as a round plate: a paper rim and a line in the page colour", () => {
    const mini = rule(css, "\n#minimap");
    expect(mini).toContain("border: 3px solid var(--hud-panel)");
    expect(mini).toContain("box-shadow: 0 0 0 3px var(--hud-page)");
  });

  it("marks the bar of the score at every tenth and fills it in the route colour", () => {
    expect(rule(css, "\n#result-bar::after")).toMatch(/repeating-linear-gradient\(/);
    expect(rule(css, "\n#result-bar-fill")).toContain("background: var(--hud-thread)");
  });

  it("gives the whole-city button a row of its own on a phone, so its two texts cannot change the height of the map", () => {
    const phone = css.slice(css.indexOf("@media (max-width: 599px)"), css.indexOf("@media (min-width: 900px)"));
    expect(phone).toMatch(/\.map-actions \{[^}]*grid-template-columns:\s*repeat\(3, minmax\(0, 1fr\)\)/);
    expect(phone).toMatch(/#map-whole \{[^}]*grid-column:\s*1 \/ -1/);
  });

  it("sets the smaller score of a phone after the general rule of the score, so it wins and the scale stays in the card", () => {
    const general = css.indexOf("\n#result-score {");
    const phone = css.indexOf("@media (max-width: 480px)", general);
    expect(general).toBeGreaterThan(-1);
    expect(phone).toBeGreaterThan(general);
    expect(css.slice(phone, css.indexOf("\n}\n", phone))).toMatch(/#result-score \{\s*font-size:\s*1\.75rem/);
    expect(rule(css, "\n.result-score-row")).toMatch(/white-space:\s*nowrap/);
  });

  it("gives the line of the map dialog the bar of what is live, and none while it is empty", () => {
    expect(rule(css, "\n#map-live")).toMatch(/border-left:\s*4px solid var\(--hud-thread-light\)/);
    expect(rule(css, "\n#map-live:empty")).toMatch(/border-left-color:\s*transparent/);
  });
});
