import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { injectShell, SHELL_MARKER } from "../scripts/shell-plugin.js";
import { pageVoice } from "../src/core/page-voice.js";
import { paletteVariables } from "../src/core/palette-vars.js";
import { palette } from "../src/core/palette.js";

const read = (path: string): string => readFileSync(fileURLToPath(new URL(path, import.meta.url)), "utf8");

const source = read("../index.html");
const page = injectShell(source);
const css = read("../src/styles.css");

/** Start tags and visible text of the page, in document order. */
function sequence(html: string): string[] {
  const body = html.slice(html.indexOf("<body>"));
  return [...body.matchAll(/<([a-z0-9]+)\b[^>]*>|([^<>]+)/gi)]
    .map((m) => (m[1] ? `<${m[1].toLowerCase()}>` : (m[2] ?? "").trim()))
    .filter((s) => s.length > 0);
}

function rule(selector: string, media?: string): string {
  const scope = media ? css.slice(css.indexOf(media)) : css;
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = new RegExp(`(?:^|\\})\\s*${escaped}\\s*\\{([^}]*)\\}`, "m").exec(scope);
  return match?.[1] ?? "";
}

describe("page shell", () => {
  it("has the marker in index.html and none left after the build step", () => {
    expect(source.includes(SHELL_MARKER)).toBe(true);
    expect(page.includes(SHELL_MARKER)).toBe(false);
  });

  it("has the Hero canvas and an empty, hidden error slot before the street section", () => {
    expect(page).toMatch(/<canvas id="hero-canvas"[^>]*aria-label="[^"]+"><\/canvas>/);
    expect(page).toContain(`aria-label="${pageVoice.heroCanvasLabel()}"`);
    expect(page).toMatch(/<p id="hero-error"[^>]*role="alert" hidden><\/p>/);
    expect(page.indexOf('id="hero-canvas"')).toBeLessThan(page.indexOf('id="block-the-road"'));
  });

  it("has the landmarks, with the skip link first", () => {
    const tags = sequence(page);
    expect(tags.indexOf("<a>")).toBeLessThan(tags.indexOf("<header>"));
    expect(tags.indexOf("<header>")).toBeLessThan(tags.indexOf("<main>"));
    expect(page).toMatch(/<a class="skip-link" href="#block-the-road">/);
    expect(page).toContain(`>${pageVoice.skipLinkLabel()}</a>`);
    expect(page).toMatch(/<section id="block-the-road" tabindex="-1">/);
  });

  it("puts the Guidance_Line directly below the headline with no element between", () => {
    const tags = sequence(page);
    const h1 = tags.indexOf("<h1>");
    expect(tags[h1 + 1]).toBe(pageVoice.heroHeadline());
    expect(tags[h1 + 2]).toBe("/h1");
    expect(tags[h1 + 3]).toBe("<p>");
    expect(page).toMatch(/<\/h1><p id="guidance-line"[^>]*><\/p>/);
    // The Hero live region announces the line once and throttled (Requirement 14.6), so the
    // line itself is not a live region and a screen reader does not read each change twice.
    expect(page).not.toMatch(/id="guidance-line"[^>]*aria-live/);
  });

  it("orders headline, guidance line, sentence, then the buttons", () => {
    const text = sequence(page);
    const at = (s: string): number => text.indexOf(s);
    expect(at(pageVoice.heroHeadline())).toBeLessThan(at(pageVoice.heroSentence()));
    expect(at(pageVoice.heroSentence())).toBeLessThan(at(pageVoice.playButtonLabel()));
  });

  it("shows the three buttons in order with relative links", () => {
    const links = [...page.matchAll(/<a class="button"[^>]*href="([^"]*)"[^>]*>([^<]*)<\/a>/g)].map((m) => ({
      href: m[1],
      label: m[2],
    }));
    expect(links).toEqual([
      { href: "../city-run/", label: "Play City Run" },
      { href: "../room-finder/", label: "Find a room" },
      { href: "../maker/", label: "Draw your own map" },
    ]);
    expect(links.map((l) => l.label)).toEqual([
      pageVoice.playButtonLabel(),
      pageVoice.roomButtonLabel(),
      pageVoice.drawButtonLabel(),
    ]);
    for (const link of links) {
      expect(link.href?.startsWith("/")).toBe(false);
      expect(/^[a-z][a-z0-9+.-]*:/i.test(link.href ?? "")).toBe(false);
    }
  });

  it("holds no absolute link or leading slash path anywhere in the page", () => {
    expect(/(?:href|src)="(?:\/|[a-z][a-z0-9+.-]*:)/i.test(page)).toBe(false);
  });
});

describe("page styles", () => {
  it("uses system fonts and 18 px body text", () => {
    expect(rule("html")).toMatch(/font-family:\s*system-ui/);
    expect(rule("body")).toMatch(/font-size:\s*18px/);
  });

  it("sets the headline to at least 32 px wide and 24 px narrow", () => {
    expect(Number(/font-size:\s*(\d+)px/.exec(rule("h1"))?.[1])).toBeGreaterThanOrEqual(24);
    expect(Number(/font-size:\s*(\d+)px/.exec(rule("h1", "@media (min-width: 768px)"))?.[1])).toBeGreaterThanOrEqual(32);
  });

  it("gives buttons and the skip link 44 px targets", () => {
    expect(rule(".button")).toMatch(/min-height:\s*44px/);
    expect(rule(".button")).toMatch(/min-width:\s*44px/);
    expect(rule(".skip-link")).toMatch(/min-height:\s*44px/);
  });

  it("shows a visible focus mark of at least 2 px", () => {
    const focus = rule("a:focus-visible,\nbutton:focus-visible,\n[tabindex]:focus-visible");
    expect(Number(/outline:\s*(\d+)px solid/.exec(focus)?.[1])).toBeGreaterThanOrEqual(2);
  });

  it("wraps long text and buttons so nothing scrolls sideways", () => {
    expect(rule("body")).toMatch(/overflow-wrap:\s*anywhere/);
    expect(rule(".actions")).toMatch(/flex-wrap:\s*wrap/);
    expect(rule("body")).not.toMatch(/\b(width|min-width):\s*\d+px/);
  });

  it("takes every colour from custom properties that exist", () => {
    const used = new Set([...css.matchAll(/var\((--[a-z-]+)\)/g)].map((m) => m[1]));
    const defined = Object.keys(paletteVariables());
    for (const name of used) expect(defined, `${name} is not set from palette.ts`).toContain(name);
    expect(/#[0-9a-f]{3,8}\b|\brgba?\(|\bhsla?\(/i.test(css)).toBe(false);
  });

  it("sets the variables from the palette values", () => {
    const vars = paletteVariables();
    expect(vars["--band-bg"]).toBe(palette.band.background);
    expect(vars["--page-text"]).toBe(palette.page.text);
  });

  it("runs no animation or transition", () => {
    expect(/\b(animation|transition)\b/.test(css)).toBe(false);
  });
});
