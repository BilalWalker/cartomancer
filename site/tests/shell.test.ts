import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { injectShell, SHELL_MARKER } from "../scripts/shell-plugin.js";
import { pageVoice } from "../src/core/page-voice.js";
import { REPOSITORY_URL } from "../src/core/shell.js";
import { paletteVariables } from "../src/core/palette-vars.js";
import { palette } from "../src/core/palette.js";

const read = (path: string): string => readFileSync(fileURLToPath(new URL(path, import.meta.url)), "utf8");

const source = read("../index.html");
const page = injectShell(source);
const css = read("../src/styles.css");

/** The width and height of a JPEG file, read from its frame header. */
function jpegSize(path: string): [number, number] {
  const bytes = readFileSync(path);
  let i = 2;
  while (i < bytes.length) {
    if (bytes[i] !== 0xff) {
      i += 1;
      continue;
    }
    const marker = bytes[i + 1]!;
    if (marker === 0xc0 || marker === 0xc2) return [bytes.readUInt16BE(i + 7), bytes.readUInt16BE(i + 5)];
    i += 2 + bytes.readUInt16BE(i + 2);
  }
  return [0, 0];
}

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

  it("has the two Zoom_Buttons after the canvas and before the band, with Page_Voice labels and symbols", () => {
    for (const [id, label, symbol] of [
      ["hero-zoom-in", pageVoice.zoomInLabel(), pageVoice.zoomInSymbol()],
      ["hero-zoom-out", pageVoice.zoomOutLabel(), pageVoice.zoomOutSymbol()],
    ] as const) {
      expect(page).toContain(`<button type="button" id="${id}" class="zoom-button" aria-label="${label}">${symbol}</button>`);
      expect(page.indexOf(`id="${id}"`)).toBeGreaterThan(page.indexOf('id="hero-canvas"'));
      expect(page.indexOf(`id="${id}"`)).toBeLessThan(page.indexOf('class="hero-band"'));
    }
    expect(page).toMatch(/<p id="hero-hint" class="wheel-hint" aria-hidden="true" hidden><\/p>/);
  });

  it("puts the Zoom_Buttons top right at 44 px, and the hint below the Play button", () => {
    const controls = rule(".zoom-controls");
    expect(controls).toMatch(/position:\s*absolute/);
    expect(controls).toMatch(/top:\s*56px/);
    expect(controls).toMatch(/right:\s*16px/);
    const button = rule(".zoom-button");
    expect(button).toMatch(/min-width:\s*44px/);
    expect(button).toMatch(/min-height:\s*44px/);
    const hint = rule(".wheel-hint");
    expect(hint).toMatch(/top:\s*112px/);
    expect(hint).toMatch(/pointer-events:\s*none/);
    expect(rule(".hero-canvas")).toMatch(/touch-action:\s*pan-y/);
  });

  it("holds a list of Sections in main, each with its own id, the Hero holding canvas and band", () => {
    const main = page.slice(page.indexOf("<main>"), page.indexOf("</main>"));
    const ids = [...main.matchAll(/<section id="([^"]+)"/g)].map((m) => m[1]);
    expect(ids).toEqual(["hero", "block-the-road", "three-views", "five-maps", "built-on-the-kit", "in-the-box"]);
    const hero = main.slice(main.indexOf('<section id="hero"'), main.indexOf('<section id="block-the-road"'));
    expect(hero).toContain('id="hero-canvas"');
    expect(hero).toContain('class="hero-band"');
    expect(hero.indexOf('id="hero-canvas"')).toBeLessThan(hero.indexOf('class="hero-band"'));
    for (const id of ["guidance-line", "actions"]) expect(hero).toContain(id);
    expect(hero.match(/class="button"/g)?.length).toBe(3);
  });

  it("shows the five maps as cards that open City Run on that map, each with a picture and its text", () => {
    const section = page.slice(page.indexOf('<section id="five-maps"'), page.indexOf('<section id="built-on-the-kit"'));
    expect(section).toContain(`<h2>${pageVoice.mapsHeading()}</h2>`);
    const links = [...section.matchAll(/<a class="card-link" data-map="([^"]+)" href="([^"]+)">/g)].map((m) => [m[1], m[2]]);
    expect(links).toEqual([
      ["town", "./city-run/?map=town"],
      ["harbour", "./city-run/?map=harbour"],
      ["twin", "./city-run/?map=twin"],
      ["country", "./city-run/?map=country"],
      ["kingsmere", "./city-run/?map=kingsmere"],
    ]);
    for (const key of ["town", "harbour", "twin", "country", "kingsmere"] as const) {
      expect(section).toContain(pageVoice.mapName(key));
      expect(section).toContain(pageVoice.mapSentence(key));
      expect(section).toContain(`src="./pictures/map-${key}.jpg" alt="${pageVoice.mapAlt(key)}"`);
    }
  });

  it("shows the three things built on the kit as cards that lead where the three buttons lead", () => {
    const section = page.slice(page.indexOf('<section id="built-on-the-kit"'), page.indexOf('<section id="in-the-box"'));
    expect(section).toContain(`<h2>${pageVoice.cardsHeading()}</h2>`);
    const links = [...section.matchAll(/<a class="card-link" data-card="([^"]+)" href="([^"]+)">/g)].map((m) => [m[1], m[2]]);
    expect(links).toEqual([
      ["cityRun", "./city-run/?map=harbour"],
      ["roomFinder", "./room-finder/"],
      ["maker", "./maker/"],
    ]);
    for (const key of ["cityRun", "roomFinder", "maker"] as const) {
      expect(section).toContain(pageVoice.cardName(key));
      expect(section).toContain(pageVoice.cardSentence(key));
      expect(section).toContain(`alt="${pageVoice.cardAlt(key)}"`);
    }
  });

  it("lists what is in the box as names with one sentence each, and ends with the footer", () => {
    const section = page.slice(page.indexOf('<section id="in-the-box"'), page.indexOf("</main>"));
    expect(section).toContain(`<h2>${pageVoice.boxHeading()}</h2>`);
    expect(section.match(/<dt>/g)?.length).toBe(5);
    for (const key of ["engine", "views", "maker", "generators", "agent"] as const) {
      expect(section).toContain(`<dt>${pageVoice.boxName(key)}</dt><dd>${pageVoice.boxSentence(key)}</dd>`);
    }
    const footer = page.slice(page.indexOf("</main>"));
// Task 14.5: the footer now also holds the repository link, so it no longer ends at the credits.
    expect(footer).toContain(`<footer class="site-footer"><p>${pageVoice.footerCredits()}</p>`);
    expect(footer.match(/<p>/g)?.length).toBe(2);
  });

  it("gives every picture a text, its size and lazy loading, and ships a file for each", () => {
    const pictures = [...page.matchAll(/<img class="card-picture" src="\.\/pictures\/([^"]+)" alt="([^"]+)" width="(\d+)" height="(\d+)" loading="lazy"/g)];
    expect(pictures).toHaveLength(8);
    for (const match of pictures) {
      expect(match[2]!.length).toBeGreaterThan(10);
      // The size written on the page is the size of the file.
      expect([match[3], match[4]]).toEqual(match[1]!.startsWith("map-") ? ["696", "360"] : ["768", "397"]);
      expect(jpegSize(fileURLToPath(new URL(`../public/pictures/${match[1]}`, import.meta.url)))).toEqual([Number(match[3]), Number(match[4])]);
      expect(existsSync(fileURLToPath(new URL(`../public/pictures/${match[1]}`, import.meta.url))), match[1]).toBe(true);
    }
  });

  it("lays the cards out one under the other on a phone and side by side on wider screens, without sideways scroll", () => {
    expect(rule(".card-grid")).toMatch(/grid-template-columns:\s*minmax\(0, 1fr\)/);
    expect(rule(".card")).toMatch(/min-width:\s*0/);
    expect(rule(".card-picture")).toMatch(/width:\s*100%/);
    expect(rule(".card-link")).toMatch(/min-height:\s*44px/);
    expect(css).toMatch(/@media \(min-width: 600px\) \{\s*\.card-grid \{\s*grid-template-columns:\s*repeat\(2, minmax\(0, 1fr\)\)/);
  });

  it("leaves no map card alone on its row: the fifth in the middle at two across, two above three from 768 px", () => {
    expect(page).toContain(`<ul class="card-grid card-grid-maps">`);
    expect(css).toMatch(/@media \(min-width: 600px\) \{\s*\.card-grid-maps > \.card:last-child:nth-child\(odd\) \{\s*grid-column: 1 \/ -1;\s*justify-self: center;/);
    expect(css).toMatch(/@media \(min-width: 768px\) \{\s*\.card-grid-maps \{\s*grid-template-columns: repeat\(6, minmax\(0, 1fr\)\)/);
    expect(css).toMatch(/\.card-grid-maps > \.card:nth-child\(-n \+ 2\) \{\s*grid-column: span 3;/);
    // The tools keep their own grid.
    expect(page).toContain(`<ul class="card-grid card-grid-three">`);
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
      { href: "./city-run/?map=harbour", label: "Play City Run" },
      { href: "./room-finder/", label: "Find a room" },
      { href: "./maker/", label: "Draw your own map" },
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

  // Requirement 16.2 as amended (owner decision 4): one address with a scheme, the repository
  // link of the footer. Before task 14.5 this test allowed none.
  it("holds no absolute link or leading slash path anywhere in the page, except the one repository link", () => {
    const absolute = [...page.matchAll(/(?:href|src)="((?:\/|[a-z][a-z0-9+.-]*:)[^"]*)"/gi)].map((m) => m[1]);
    expect(absolute).toEqual([REPOSITORY_URL]);
    expect(REPOSITORY_URL).toBe("https://github.com/BilalWalker/cartomancer");
  });

  it("shows exactly one link to the repository, in the footer, named by the Page_Voice", () => {
    const footer = page.slice(page.indexOf("<footer"));
    expect(footer).toContain(`<a class="repo-link" href="${REPOSITORY_URL}">${pageVoice.repoLinkText()}</a>`);
    expect(page.match(/class="repo-link"/g)?.length).toBe(1);
    expect(pageVoice.repoLinkText()).toMatch(/Cartomancer repository/);
    // An ordinary link: it opens in the same tab and the page loads nothing from that address.
    expect(footer).not.toMatch(/<a class="repo-link"[^>]*(target|ping|rel)=/);
    expect(page).not.toMatch(/<(?:script|link|img|iframe)[^>]*(?:src|href)="[a-z][a-z0-9+.-]*:/i);
    expect(rule(".repo-link")).toMatch(/min-height:\s*44px/);
  });
});

describe("page styles", () => {
  it("sets the text in Work Sans with the fonts of the system behind it, and 18 px body text", () => {
    // Owner decision 7 (criterion 13.9): font files shipped with the page are allowed.
    expect(rule("html")).toMatch(/font-family:\s*"Work Sans", system-ui, -apple-system, "Segoe UI", Roboto/);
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

  it("makes the Hero a full-bleed element at least one screen high, the canvas covering it", () => {
    const hero = rule(".hero");
    expect(hero).toMatch(/position:\s*relative/);
    expect(hero).toMatch(/min-height:\s*100svh/);
    // The 100vh fallback is declared before 100svh.
    expect(hero.indexOf("100vh")).toBeGreaterThanOrEqual(0);
    expect(hero.indexOf("100vh")).toBeLessThan(hero.indexOf("100svh"));
    const canvas = rule(".hero-canvas");
    expect(canvas).toMatch(/position:\s*absolute/);
    expect(canvas).toMatch(/inset:\s*0/);
  });

  it("lays the Hero_Band over the map as a vertical gradient from palette variables", () => {
    const band = rule(".hero-band");
    expect(band).toMatch(/linear-gradient\(\s*to bottom/);
    expect(band).toContain("var(--hero-band)");
    expect(band).toContain("var(--hero-band-min-opacity)");
    expect(paletteVariables()["--hero-band"]).toBe(palette.band.heroBand);
    expect(paletteVariables()["--hero-band-min-opacity"]).toBe("85%");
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

describe("look of the page", () => {
  it("names the site in the header and links to three Sections of the page", () => {
    const header = page.slice(page.indexOf("<header"), page.indexOf("</header>"));
    expect(header).toContain(`<span class="site-mark" aria-hidden="true"></span>${pageVoice.siteName()}</span>`);
    expect(header).toContain(`<nav class="site-nav" aria-label="${pageVoice.navLabel()}">`);
    const links = [...header.matchAll(/<a href="([^"]+)">([^<]+)<\/a>/g)].map((m) => [m[1], m[2]]);
    expect(links).toEqual([
      ["#five-maps", pageVoice.navMaps()],
      ["#built-on-the-kit", pageVoice.navCards()],
      ["#in-the-box", pageVoice.navBox()],
    ]);
    // Each target is a Section of the page.
    for (const [href] of links) expect(page).toContain(`<section id="${href!.slice(1)}"`);
    // Not shown where the row has room for the name only; 44 px targets where shown.
    expect(rule(".site-nav")).toMatch(/display:\s*none/);
    expect(css).toMatch(/@media \(min-width: 600px\) \{\s*\.site-nav \{\s*display:\s*flex/);
    expect(rule(".site-nav a")).toMatch(/min-height:\s*44px/);
  });

  it("keeps one solid button in the Hero and outlines the other two", () => {
    const outlined = rule(".button");
    expect(outlined).toContain("background: var(--band-strip)");
    expect(outlined).toContain("border: 1px solid var(--band-text)");
    const solid = rule('.button[data-button="play"]');
    expect(solid).toContain("background: var(--band-button)");
    expect(solid).toContain("color: var(--band-button-text)");
    expect(css.match(/background: var\(--band-button\)/g)?.length).toBe(1);
  });

  it("shows the Guidance_Line as a strip with a bar on its left, and no strip while it is empty", () => {
    const line = rule(".guidance");
    // The bar lies outside the box of the line, so the text is never drawn on it.
    expect(line).toContain("box-shadow: -4px 0 0 var(--band-thread)");
    expect(line).not.toMatch(/border-left/);
    expect(line).toMatch(/font-weight:\s*600/);
    expect(line).toMatch(/font-variant-numeric:\s*tabular-nums/);
    expect(line).toMatch(/min-height:\s*calc\(1\.5em \+ 8px\)/);
    expect(rule(".guidance:empty")).toMatch(/visibility:\s*hidden/);
    expect(rule(".lead")).toMatch(/max-width:\s*58ch/);
  });

  it("draws the Zoom_Buttons as neutral panels, not in the button colour", () => {
    const button = rule(".zoom-button");
    expect(button).toContain("background: var(--page-panel)");
    expect(button).toContain("color: var(--page-text)");
    expect(button).toContain("border: 1px solid var(--page-rule)");
  });

  it("sets Section headings to 32 px from 768 px and the top padding of a Section to 48 px", () => {
    expect(css).toMatch(/@media \(min-width: 768px\) \{[^@]*main > section:not\(\.hero\) > h2 \{\s*font-size:\s*32px/);
    expect(rule("main > section:not(.hero)")).toMatch(/padding:\s*48px 16px/);
  });

  it("makes the whole card open its link and outlines it under the pointer", () => {
    expect(rule(".card")).toMatch(/position:\s*relative/);
    expect(rule(".card")).toMatch(/border-radius:\s*10px/);
    const cover = rule(".card-link::after");
    expect(cover).toMatch(/position:\s*absolute/);
    expect(cover).toMatch(/inset:\s*0/);
    expect(rule(".card:hover")).toContain("outline: 2px solid var(--page-thread)");
  });
});

describe("the look the four pages share", () => {
  const NAME = /font-family:\s*"Urbanist", system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif/;

  it("sets every name in Urbanist at weight 800: the headline, the Section headings, the site, a card, an item of the box", () => {
    for (const selector of ["h1", "main > section:not(.hero) > h2", ".site-name", ".card-name", ".box-item dt"]) {
      expect(rule(selector), selector).toMatch(NAME);
      expect(rule(selector), selector).toMatch(/font-weight:\s*800/);
    }
    // No serif is left on the page.
    expect(css).not.toMatch(/Georgia|Palatino|[ ,]serif;/);
  });

  it("declares three font faces, each a file of the page shown at once in a system font until it arrives", () => {
    const faces = [...css.matchAll(/@font-face \{([^}]*)\}/g)].map((m) => m[1] ?? "");
    expect(faces).toHaveLength(3);
    const files = faces.map((face) => /src:\s*url\("\/fonts\/([A-Za-z-]+\.woff2)"\) format\("woff2"\)/.exec(face)?.[1]);
    expect(files).toEqual(["Urbanist-ExtraBold.woff2", "WorkSans-Regular.woff2", "WorkSans-SemiBold.woff2"]);
    for (const face of faces) expect(face).toMatch(/font-display:\s*swap/);
    // No address with a host: the files come from the origin of the page (16.4).
    expect(css).not.toMatch(/url\(\s*["']?(?:[a-z]+:)?\/\//i);
    const source = read("../index.html");
    for (const file of files) {
      expect(source).toContain(`<link rel="preload" href="./fonts/${file}" as="font" type="font/woff2" crossorigin />`);
    }
  });

  it("lifts a surface from the page with an edge and a shadow in the shadow colour of the palette", () => {
    for (const selector of [".card", ".street-panel", ".three-view-canvas", ".zoom-controls"]) {
      expect(rule(selector), selector).toMatch(/color-mix\(in srgb, var\(--page-shadow\) \d+%, transparent\)/);
    }
    expect(rule('.button[data-button="play"]')).toMatch(/0 0 28px color-mix\(in srgb, var\(--band-button\) 40%, transparent\)/);
    expect(css).not.toMatch(/transition|animation|@keyframes/);
  });

  it("numbers the Sections from the style sheet, so the number is no text of the page", () => {
    expect(rule("main")).toMatch(/counter-reset:\s*sheet/);
    expect(rule("main > section:not(.hero)")).toMatch(/counter-increment:\s*sheet/);
    const number = rule("main > section:not(.hero) > h2::before");
    expect(number).toMatch(/content:\s*counter\(sheet, decimal-leading-zero\)/);
    expect(number).toContain("color: var(--page-accent)");
    expect(page).not.toMatch(/<h2>\s*0\d/);
  });

  it("numbers the five map cards I to V in a corner of each card", () => {
    expect(rule(".card-grid-maps")).toMatch(/counter-reset:\s*card/);
    expect(rule(".card-grid-maps > .card")).toMatch(/counter-increment:\s*card/);
    const corner = rule(".card-grid-maps > .card::before");
    expect(corner).toMatch(/content:\s*counter\(card, upper-roman\)/);
    expect(corner).toMatch(/position:\s*absolute/);
    // The cover of the link lies over the number, so a click on it still opens the card.
    expect(rule(".card-link::after")).toMatch(/inset:\s*0/);
  });

  it("writes labels in small spaced capitals: the links of the header, the name of a view, the action of a card", () => {
    for (const selector of [".site-nav a", ".three-view figcaption strong", ".card-action"]) {
      const body = rule(selector);
      expect(body, selector).toMatch(/text-transform:\s*uppercase/);
      expect(body, selector).toMatch(/letter-spacing:\s*0\.\d+em/);
      expect(body, selector).toMatch(/font-weight:\s*700/);
    }
  });

  // Day dispatch (task 17.1): the header is in the page colours now, not on the dark band, so
  // the mark and the page icon take the button colours of the page.
  it("draws the mark as a tile in the accent with a turn on it", () => {
    const mark = rule(".site-mark");
    expect(mark).toMatch(/linear-gradient\(var\(--page-button-text\), var\(--page-button-text\)\) 6px 5px \/ 3px 11px no-repeat/);
    expect(mark).toMatch(/linear-gradient\(var\(--page-button-text\), var\(--page-button-text\)\) 6px 13px \/ 10px 3px no-repeat/);
    expect(mark).toContain("var(--page-button);");
    const icon = read("../public/favicon.svg");
    expect(icon).toContain(palette.page.button);
    expect(icon).toContain(palette.page.buttonText);
  });

  it("puts an edge round a map on the page and a bar beside every live line", () => {
    expect(rule(".three-view-canvas")).toMatch(/box-shadow:\s*0 0 0 1px var\(--page-edge\)/);
    for (const selector of [".guidance", ".street-line", ".three-views-message"]) {
      expect(rule(selector), selector).toMatch(/box-shadow:\s*-4px 0 0 var\(--(band|page)-thread\)/);
    }
  });

  it("lists what is in the box as rows under thin lines, a name beside its sentence from 768 px", () => {
    expect(rule(".box-item")).toContain("border-top: 1px solid var(--page-hairline)");
    expect(css).toMatch(/@media \(min-width: 768px\) \{[^@]*\.box-item \{\s*display: grid;\s*grid-template-columns: minmax\(0, 1fr\) minmax\(0, 2fr\)/);
  });
});

describe("map cards", () => {
  it("say on a second line what a click does, and the three other cards keep one sentence", () => {
    expect(pageVoice.mapAction()).toBe("Drive this map");
    const maps = page.slice(page.indexOf('<section id="five-maps"'), page.indexOf('<section id="built-on-the-kit"'));
    expect(maps.match(/<p class="card-action">Drive this map<\/p><\/li>/g)?.length).toBe(5);
    // The line follows the sentence of its card.
    expect(maps.match(/<p class="card-text">[^<]+<\/p><p class="card-action">/g)?.length).toBe(5);
    const tools = page.slice(page.indexOf('<section id="built-on-the-kit"'), page.indexOf('<section id="in-the-box"'));
    expect(tools).not.toContain("card-action");
    expect(page.match(/class="card-action"/g)?.length).toBe(5);
  });
});

describe("Click_Hint", () => {
  it("is visible text in the Hero_Band, below the Guidance_Line, written into the page without script", () => {
    expect(pageVoice.clickHint()).toBe("Click a place on the map to send the vehicle there.");
    expect(page).toContain(`</p><p id="hero-click-hint" class="click-hint">${pageVoice.clickHint()}</p><p class="lead">`);
    expect(page).toMatch(/<p id="guidance-line" class="guidance"><\/p><p id="hero-click-hint"/);
    expect(page).not.toMatch(/id="hero-click-hint"[^>]*(hidden|aria-hidden)/);
    // A line of its own: not the slot of the Wheel_Hint and the Touch_Hint.
    expect(page.match(/id="hero-hint"/g)?.length).toBe(1);
    expect(rule(".click-hint[hidden]")).toMatch(/display:\s*none/);
  });

  it("costs the band no height on a narrow screen: a chip above the band that takes no pointer", () => {
    const chip = rule(".click-hint");
    expect(chip).toMatch(/position:\s*absolute/);
    expect(chip).toMatch(/bottom:\s*100%/);
    expect(chip).toMatch(/pointer-events:\s*none/);
    // Its own ground, so it does not rely on the band under it.
    expect(chip).toContain("background: var(--page-panel)");
    expect(chip).toContain("color: var(--page-text)");
    expect(rule(".hero-band")).toMatch(/position:\s*relative/);
    // From 768 px it stands in the row of the Guidance_Line.
    expect(rule(".click-hint", "@media (min-width: 768px) {\n  h1")).toMatch(/position:\s*static/);
  });
});

describe("page icon", () => {
  it("links the icon from the public folder, so the build keeps it beside the page", () => {
    expect(source).toContain('<link rel="icon" type="image/svg+xml" href="./favicon.svg" />');
    const icon = read("../public/favicon.svg");
    expect(icon.startsWith("<svg")).toBe(true);
    expect(icon).toContain('viewBox="0 0 32 32"');
  });
});
