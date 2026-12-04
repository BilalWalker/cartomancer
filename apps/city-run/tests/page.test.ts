import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { TOUCH_CONTROLS_CSS } from "../src/input/touch-controls.js";
import { ELEMENT_IDS } from "../src/ui/ids.js";
import { homeLinkLabel, mapChoiceLabel, mapTitle } from "../src/voice.js";

const read = (rel: string): string =>
  readFileSync(fileURLToPath(new URL(rel, import.meta.url)), "utf8");

const html = read("../index.html");
const css = read("../src/styles.css");

/** The opening tag that carries `id="..."`. */
function tagOf(id: string): string {
  const match = new RegExp(`<[a-z0-9]+\\b[^>]*\\bid="${id}"[^>]*>`).exec(html);
  if (match === null) throw new Error(`no element with id ${id}`);
  return match[0];
}

describe("index.html", () => {
  it("sets lang, title, viewport, stylesheet and script", () => {
    expect(html).toMatch(/<html lang="en">/);
    expect(html).toMatch(/<title>\s*\S[^<]*<\/title>/);
    expect(html).toContain('<meta name="viewport" content="width=device-width, initial-scale=1"');
    expect(html).toContain('<link rel="stylesheet" href="./src/styles.css"');
    expect(html).toContain('<script type="module" src="./src/main.ts"></script>');
  });

  it("has every contract id exactly once", () => {
    for (const id of Object.values(ELEMENT_IDS)) {
      const count = html.split(`id="${id}"`).length - 1;
      expect({ id, count }).toEqual({ id, count: 1 });
    }
  });

  it("has the landmarks", () => {
    expect(html).toMatch(/<main\b/);
    expect(html).toMatch(/<nav\b[^>]*aria-label="[^"]+"/);
    expect(html).toMatch(/<section\b[^>]*aria-label="[^"]+"/);
  });

  it("labels the canvases", () => {
    const canvases = html.match(/<canvas\b[^>]*>/g) ?? [];
    expect(canvases).toHaveLength(3);
    for (const tag of canvases) expect(tag).toMatch(/aria-label="[^"]+"/);
  });

  it("has the two live regions", () => {
    expect(tagOf(ELEMENT_IDS.hudGuidance)).toContain('aria-live="polite"');
    expect(tagOf(ELEMENT_IDS.hudMessage)).toContain('role="status"');
    expect(tagOf(ELEMENT_IDS.mapLive)).toContain('aria-live="polite"');
  });

  it("starts with the overlay and the result panel hidden", () => {
    const overlay = tagOf(ELEMENT_IDS.mapOverlay);
    expect(overlay).toContain('role="dialog"');
    expect(overlay).toContain('aria-modal="true"');
    expect(overlay).toMatch(/\bhidden\b/);
    expect(tagOf(ELEMENT_IDS.result)).toMatch(/\bhidden\b/);
  });

  it("leaves the touch buttons to the script", () => {
    expect(html).not.toContain("data-button");
    expect(tagOf(ELEMENT_IDS.touchControlsSlot)).toContain("<div");
  });

  it("keeps the touch slot inside the main view section, not in the controls nav", () => {
    const view = /<section id="main-view-section"[\s\S]*?\n      <\/section>/.exec(html)?.[0] ?? "";
    expect(view).toContain('id="touch-controls-slot"');
    const nav = /<nav id="controls"[\s\S]*?<\/nav>/.exec(html)?.[0] ?? "";
    expect(nav).not.toContain("touch-controls-slot");
    expect(nav).toContain('id="map-button"');
  });
});

describe("styles.css", () => {
  it("uses no hex or named colours", () => {
    expect(css).not.toMatch(/#[0-9a-fA-F]{3,8}\b(?=\s*[;,)])/);
    for (const name of ["red", "blue", "white", "black", "green", "gray", "grey", "yellow", "orange"]) {
      expect(css).not.toMatch(new RegExp(`:\\s*[^;{}]*\\b${name}\\b`, "i"));
    }
  });

  it("has focus, hidden and responsive rules", () => {
    expect(css).toContain(":focus-visible");
    expect(css).toMatch(/\[hidden\]\s*\{\s*display:\s*none\s*!important/);
    expect(css).toContain("(max-width");
    expect(css).toContain("(pointer: coarse)");
  });

  it("contains the touch control rules verbatim", () => {
    expect(css).toContain(TOUCH_CONTROLS_CSS);
  });
});

describe("page icon", () => {
  it("links the icon in the public folder by a relative path", () => {
    expect(html).toContain('<link rel="icon" type="image/svg+xml" href="./favicon.svg" />');
    const icon = read("../public/favicon.svg");
    expect(icon.startsWith("<svg")).toBe(true);
    expect(icon).toContain('viewBox="0 0 32 32"');
  });
});

describe("page chrome", () => {
  it("has a title row with the page name and one link back to the landing page", () => {
    const head = /<header class="page-head">([\s\S]*?)<\/header>/.exec(html)?.[1] ?? "";
    expect(head).toContain('<h1 class="page-title">City Run</h1>');
    expect(head).toContain(`<a class="home-link" href="../">${homeLinkLabel()}</a>`);
    // The one link of the page that leaves its folder, and it is relative.
    expect(html.match(/<a\b/g)?.length).toBe(1);
    expect(html).not.toMatch(/href="https?:/);
  });

  it("says in the title row of the map dialog what the dialog is for", () => {
    expect(html).toContain(`<h2 id="map-title">${mapTitle()}</h2>`);
    const overlay = html.slice(html.indexOf('id="map-overlay"'));
    // The title comes before the map and takes no focus, so the Tab order is unchanged.
    expect(overlay.indexOf('id="map-title"')).toBeLessThan(overlay.indexOf('id="full-map"'));
    expect(overlay.indexOf('id="full-map"')).toBeLessThan(overlay.indexOf('id="map-whole"'));
    expect(overlay.indexOf('id="map-whole"')).toBeLessThan(overlay.indexOf('id="map-close"'));
  });

  it("labels the map list as a map and shows the key of the map button apart", () => {
    expect(html).toContain(`<span>${mapChoiceLabel()}</span>`);
    expect(html).toContain('<button id="map-button" type="button">Map<span class="key-hint"> (M)</span></button>');
    expect(css).toMatch(/@media \(pointer: coarse\) \{[\s\S]*?\.key-hint \{\s*display: none/);
  });

  // Since Night dispatch (task 19.1): a plain button is the second surface with a line round it and the text colour
  // of a surface (before: the panel colour with text and line in the button colour).
  it("keeps one solid button in the map dialog and draws the others plain", () => {
    const outlined = /#map-close,\s*#map-turn-left,\s*#map-turn-right,\s*#map-tilt-more,\s*#map-tilt-less,\s*#map-flat \{([^}]*)\}/.exec(css)?.[1] ?? "";
    expect(outlined).toContain("background: var(--hud-raised)");
    expect(outlined).toContain("color: var(--hud-text)");
    expect(outlined).toContain("border: 1px solid var(--hud-line)");
    expect(outlined).not.toContain("#map-whole");
  });

  it("has no CSS motion of its own", () => {
    const own = css.replace(/@media \(prefers-reduced-motion: reduce\) \{[\s\S]*$/, "");
    expect(own).not.toMatch(/transition\s*:|animation\s*:|@keyframes/);
  });
});

