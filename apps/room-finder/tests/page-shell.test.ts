import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

import { fillShell, SHELL_IDS, showPageError, type ShellElement } from "../src/page-shell.js";
import { palette } from "../src/palette.js";
import { applyTheme, themeVariables } from "../src/theme.js";
import * as voice from "../src/voice.js";

const html = readFileSync(fileURLToPath(new URL("../index.html", import.meta.url)), "utf8");
const css = readFileSync(fileURLToPath(new URL("../src/styles.css", import.meta.url)), "utf8");

function fakeDoc() {
  const elements = new Map<string, ShellElement>();
  for (const id of Object.values(SHELL_IDS)) elements.set(id, { textContent: "", hidden: true });
  return {
    title: "",
    elements,
    getElementById: (id: string) => elements.get(id) ?? null,
  };
}

describe("index.html", () => {
  it("has a language, the landmarks and the module script", () => {
    expect(html).toMatch(/<html lang="en">/);
    expect(html).toContain("<header");
    expect(html).toContain("<main");
    for (const id of [
      "choosers",
      "step-list",
      "guidance",
      "position-controls",
      "link-controls",
      "map-canvas",
    ]) {
      expect(html).toContain(`id="${id}"`);
    }
    expect(html).toContain('src="/src/main.ts"');
  });

  it("holds no visible sentences and loads no outside file", () => {
    const body = html.slice(html.indexOf("<body>"));
    expect(body.replace(/<[^>]*>/g, "").trim()).toBe("");
    expect(html).not.toMatch(/https?:\/\//);
    expect(html).not.toContain("<img");
    expect(html).not.toContain("<link");
  });

  it("every id the shell fills exists in the page", () => {
    for (const id of Object.values(SHELL_IDS)) expect(html).toContain(`id="${id}"`);
  });
});

describe("theme", () => {
  it("sets one custom property for every page colour", () => {
    const set: Record<string, string> = {};
    applyTheme({ style: { setProperty: (n, v) => void (set[n] = v) } });
    expect(Object.keys(set).length).toBe(Object.keys(palette.page).length);
    expect(set["--page-text-muted"]).toBe(palette.page.textMuted);
    expect(set).toEqual(themeVariables());
  });

  it("styles.css uses only custom properties the theme sets", () => {
    // Sizes (not colours) are declared in the style sheet itself.
    const ownSizes = [...css.matchAll(/(--(?:row-height|row-gap))\s*:/g)].map((m) => m[1]!);
    const names = new Set([...Object.keys(themeVariables()), ...ownSizes]);
    const used = [...css.matchAll(/var\((--[a-z-]+)\)/g)].map((m) => m[1]!);
    expect(used.length).toBeGreaterThan(0);
    for (const name of used) expect(names.has(name)).toBe(true);
  });

  it("styles.css loads no font or image and has no fixed width wider than 375", () => {
    // max-width is allowed: it never forces a sideways scroll.
    expect(css).not.toMatch(/@font-face|@import|url\(/);
    for (const m of css.matchAll(/(?<![-\w])width:\s*(\d+)px/g)) expect(Number(m[1])).toBeLessThanOrEqual(375);
  });
});

describe("page shell text", () => {
  it("comes from the voice layer", () => {
    const doc = fakeDoc();
    fillShell(doc);
    expect(doc.title).toBe(voice.pageTitle());
    expect(doc.elements.get(SHELL_IDS.title)!.textContent).toBe(voice.pageTitle());
    expect(doc.elements.get(SHELL_IDS.aboutSummary)!.textContent).toBe(voice.aboutSummary());
    expect(voice.aboutSummary()).toBe("About this guide");
    expect(doc.elements.get(SHELL_IDS.oneFloor)!.textContent).toBe(voice.oneFloorLine());
    expect(doc.elements.get(SHELL_IDS.cannotLocate)!.textContent).toBe(voice.cannotLocateLine());
  });

  it("says that the clinic is invented and names the kit", () => {
    const doc = fakeDoc();
    fillShell(doc);
    expect(doc.elements.get(SHELL_IDS.invented)!.textContent).toBe(voice.inventedLine());
    expect(voice.inventedLine()).toContain("invented");
    expect(doc.elements.get(SHELL_IDS.closedPassage)!.textContent).toBe(voice.closedPassageLine());
  });

  it("keeps that line inside the closed details and links to nothing outside the folder", () => {
    const details = /<details id="about-details">([\s\S]*?)<\/details>/.exec(html)?.[1] ?? "";
    expect(details).toContain('id="invented-line"');
    // Task 10.4: the header now holds one link to the folder above, the landing page of the
    // kit. Before it this test allowed no address that leaves the folder; it still allows no
    // address with a scheme.
    expect(html).not.toMatch(/href="https?:/);
    expect(html.match(/href="\.\.\//g)?.length).toBe(1);
  });

  it("has one link back to the landing page in the header, named by the voice", () => {
    const header = /<header id="page-header">([\s\S]*?)<\/header>/.exec(html)?.[1] ?? "";
    expect(header).toContain('<a id="home-link" href="../"></a>');
    // Before the details in the page, so it stands on the line of the summary.
    expect(header.indexOf('id="home-link"')).toBeLessThan(header.indexOf('id="about-details"'));
    expect(header.indexOf('id="home-link"')).toBeGreaterThan(header.indexOf('id="example-routes"'));
    const doc = fakeDoc();
    fillShell(doc);
    expect(doc.elements.get(SHELL_IDS.home)!.textContent).toBe(voice.homeLinkLabel());
    expect(voice.homeLinkLabel()).toBe("Cartomancer");
  });

  it("shows an error message in the alert element", () => {
    const doc = fakeDoc();
    showPageError(doc, voice.mapLoadError("bad"));
    const el = doc.elements.get(SHELL_IDS.error)!;
    expect(el.textContent).toBe(voice.mapLoadError("bad"));
    expect(el.hidden).toBe(false);
  });
});
