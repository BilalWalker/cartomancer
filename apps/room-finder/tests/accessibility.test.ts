// Keyboard, screen reader and small screen checks on the built page: its
// HTML text and its CSS. Real layout, focus and touch sizes are measured in
// the browser by the end-to-end specs; these checks keep the markup and the
// style rules they rely on from drifting.
import { mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { build } from "vite";

import { WORLD_HEIGHT, WORLD_WIDTH } from "../src/map/clinic-layout.js";
import {
  CANVAS_ID,
  fillShell,
  REGION_IDS,
  SHELL_IDS,
  type ShellElement,
} from "../src/page-shell.js";
import * as voice from "../src/voice.js";

const APP_ROOT = fileURLToPath(new URL("..", import.meta.url));

function listFiles(folder: string): string[] {
  const found: string[] = [];
  for (const name of readdirSync(folder)) {
    const full = join(folder, name);
    if (statSync(full).isDirectory()) found.push(...listFiles(full));
    else found.push(full);
  }
  return found;
}

/** The text between the braces that follow the first match of `head`, balanced. */
function blockAfter(css: string, head: RegExp): string | undefined {
  const match = head.exec(css);
  if (match === null) return undefined;
  const open = css.indexOf("{", match.index);
  let depth = 0;
  for (let i = open; i < css.length; i++) {
    if (css[i] === "{") depth += 1;
    else if (css[i] === "}") {
      depth -= 1;
      if (depth === 0) return css.slice(open + 1, i);
    }
  }
  return undefined;
}

const squash = (text: string): string => text.replace(/\s+/g, "");

describe("built page", () => {
  let outDir = "";
  let html = "";
  let css = "";

  beforeAll(async () => {
    outDir = mkdtempSync(join(tmpdir(), "room-finder-a11y-"));
    await build({ root: APP_ROOT, logLevel: "silent", build: { outDir, emptyOutDir: true } });
    const files = listFiles(outDir);
    html = readFileSync(join(outDir, "index.html"), "utf8");
    css = files
      .filter((file) => file.endsWith(".css"))
      .map((file) => readFileSync(file, "utf8"))
      .join("\n");
  }, 60_000);

  afterAll(() => {
    if (outDir !== "") rmSync(outDir, { recursive: true, force: true });
  });

  describe("reading order and tab order", () => {
    it("lists the regions in reading order, which is the DOM order the tab order follows", () => {
      // Since the page layout of group 9 the floor plan comes first, then the
      // Choosers, the guidance line, the Step_List and the compact controls.
      const ids = [
        "page-header",
        "page-main",
        "map-region",
        "map-canvas",
        "choosers",
        "guidance",
        "step-list-region",
        "position-controls",
        "link-controls",
      ];
      const positions = ids.map((id) => html.indexOf(`id="${id}"`));
      for (const [index, position] of positions.entries()) {
        expect(position, ids[index]).toBeGreaterThanOrEqual(0);
      }
      expect(positions).toEqual([...positions].sort((a, b) => a - b));
    });

    it("sets no positive tabindex in the page or in any script", () => {
      expect(html).not.toMatch(/tabindex="[1-9]/);
      const scripts = listFiles(outDir)
        .filter((file) => file.endsWith(".js"))
        .map((file) => readFileSync(file, "utf8"))
        .join("\n");
      for (const match of scripts.matchAll(/["']tabindex["']\s*,\s*["']([^"']*)["']/g)) {
        expect(match[1]).toBe("0");
      }
    });

    it("sets no CSS order, so the visual order is the DOM order", () => {
      expect(css).not.toMatch(/[;{\s]order\s*:/);
    });
  });

  describe("focus rings", () => {
    it("draws a visible outline with the palette's focus colour on :focus-visible", () => {
      const rule = blockAfter(css, /:focus-visible\s*\{/);
      expect(rule).toBeDefined();
      const body = squash(rule ?? "");
      expect(body).toContain("var(--page-focus-ring)");
      const width = /outline:(\d+)px/.exec(body);
      expect(Number(width?.[1])).toBeGreaterThanOrEqual(2);
    });

    it("never removes an outline", () => {
      expect(squash(css)).not.toMatch(/outline:(none|0)[;}]/);
    });
  });

  describe("small screen", () => {
    it("gives every button and field a 48 by 48 target under a coarse pointer", () => {
      const media = blockAfter(css, /@media\s*\(\s*pointer\s*:\s*coarse\s*\)/);
      expect(media).toBeDefined();
      const body = squash(media ?? "");
      expect(body).toMatch(/(^|[,}])button[,{]/);
      expect(body).toMatch(/(^|[,}])input[,{]/);
      expect(body).toContain("min-width:48px");
      expect(body).toContain("min-height:48px");
    });

    it("shapes the map box like the floor, so fitting leaves no empty bands", () => {
      const rule = blockAfter(css, /#map-container\s*\{/);
      const body = squash(rule ?? "");
      const ratio = /aspect-ratio:(\d+)\/(\d+)/.exec(body);
      expect(ratio).not.toBeNull();
      expect(Number(ratio?.[1]) / Number(ratio?.[2])).toBeCloseTo(WORLD_WIDTH / WORLD_HEIGHT, 6);
    });

    it("lets text wrap, lets flex rows wrap, and caps field width at the screen", () => {
      const compact = squash(css);
      expect(compact).toContain("overflow-wrap:anywhere");
      expect(compact).toContain("flex-wrap:wrap");
      expect(squash(blockAfter(css, /(^|[}\s,])button,\s*input\s*\{/) ?? "")).toContain("max-width:100%");
    });

    it("keeps each room list to about five rows high and lets it scroll", () => {
      const body = squash(blockAfter(css, /#choosers\s+ul\s*\{/) ?? "");
      expect(body).toMatch(/max-height:calc\(5\*\(var\(--row-height\)\+var\(--row-gap\)\)/);
      expect(body).toContain("overflow-y:auto");
    });

    it("makes a list row at least 48 pixels high under a coarse pointer", () => {
      const media = squash(blockAfter(css, /@media\s*\(\s*pointer\s*:\s*coarse\s*\)/) ?? "");
      expect(media).toMatch(/--row-height:max\(3rem,48px\)/);
    });

    it("puts the floor plan left and sticky from 900 pixels, in one column below", () => {
      // The build may write the query as (min-width: 900px) or (width >= 900px)
      // and may reorder the declarations of a rule.
      const wide = squash(
        blockAfter(css, /@media\s*\(\s*(min-width\s*:\s*|width\s*>=\s*)900px\s*\)/) ?? "",
      );
      expect(squash(blockAfter(wide, /#page-grid\s*\{/) ?? "")).toContain(
        "grid-template-columns:minmax(0,3fr)minmax(320px,2fr)",
      );
      const sticky = squash(blockAfter(wide, /#map-region\s*\{/) ?? "");
      expect(sticky).toContain("position:sticky");
      expect(sticky).toContain("top:8px");
      const narrow = squash(blockAfter(css, /#page-grid\s*\{/) ?? "");
      expect(narrow).toContain("grid-template-columns:minmax(0,1fr)");
    });

    it("keeps the floor plan at the top of a tall one-column page while the rest scrolls", () => {
      const tall = squash(
        blockAfter(
          css,
          /@media\s*\(\s*(max-width\s*:\s*|width\s*<=\s*)899px\s*\)\s*and\s*\(\s*(min-height\s*:\s*|height\s*>=\s*)600px\s*\)/,
        ) ?? "",
      );
      const region = squash(blockAfter(tall, /#map-region\s*\{/) ?? "");
      expect(region).toContain("position:sticky");
      expect(region).toContain("top:0");
      // The rows that scroll under the plan must not show through it.
      expect(region).toContain("background:var(--page-page)");
      expect(tall).toContain("scroll-padding-top:");
    });

    it("keeps the one-floor and cannot-locate lines in a closed details element", () => {
      const details = /<details id="about-details">([\s\S]*?)<\/details>/.exec(html)?.[1] ?? "";
      expect(details).toContain('<summary id="about-summary">');
      expect(details).toContain('id="one-floor-line"');
      expect(details).toContain('id="cannot-locate-line"');
      expect(html).not.toMatch(/<details[^>]*\sopen/);
    });

    it("has one intro line under the heading", () => {
      const header = /<header id="page-header">([\s\S]*?)<\/header>/.exec(html)?.[1] ?? "";
      const outside = header.replace(/<details[\s\S]*?<\/details>/, "");
      expect(outside.match(/<p\b/g)?.length).toBe(1);
    });

    it("sets no fixed width wider than 375 pixels", () => {
      for (const m of css.matchAll(/(?<![-\w])width:\s*(\d+)px/g)) {
        expect(Number(m[1])).toBeLessThanOrEqual(375);
      }
    });

    it("has a viewport meta tag so a phone uses its own width", () => {
      expect(html).toMatch(/<meta name="viewport" content="width=device-width, initial-scale=1"/);
    });
  });

  describe("canvas and help text", () => {
    it("has the elements the shell fills, with the text alternative hidden only visually", () => {
      for (const id of Object.values(SHELL_IDS)) expect(html, id).toContain(`id="${id}"`);
      for (const id of Object.values(REGION_IDS)) expect(html, id).toContain(`id="${id}"`);
      expect(html).toMatch(/id="map-alternative" class="visually-hidden"/);
      const tag = /<p id="map-alternative"[^>]*>/.exec(html)?.[0] ?? "";
      expect(tag).not.toMatch(/\shidden[\s>=]/);
      expect(tag).not.toContain("aria-hidden");
      expect(css).toContain(".visually-hidden");
    });

    it("gives the kit view its own live region, apart from the page's Live_Region", () => {
      expect(html).toMatch(/<p id="view-live-region" class="visually-hidden">/);
      expect(html).toMatch(/<p id="live-region" role="status" aria-live="polite">/);
      const main = readFileSync(join(APP_ROOT, "src", "main.ts"), "utf8");
      expect(main).toContain('liveRegion: document.getElementById("view-live-region")');
    });

    it("has no sentences in the built page text: all of it comes from the voice layer", () => {
      const body = html.slice(html.indexOf("<body>"), html.indexOf("<script", html.indexOf("<body>")));
      expect(body.replace(/<[^>]*>/g, "").trim()).toBe("");
    });
  });
});

describe("shell text for the canvas, the regions and the help", () => {
  function fakeDoc() {
    const elements = new Map<string, ShellElement & { attributes: Map<string, string> }>();
    const ids = [...Object.values(SHELL_IDS), ...Object.values(REGION_IDS), CANVAS_ID];
    for (const id of ids) {
      const attributes = new Map<string, string>();
      elements.set(id, {
        textContent: "",
        hidden: true,
        attributes,
        setAttribute: (name, value) => void attributes.set(name, value),
      });
    }
    return { title: "", elements, getElementById: (id: string) => elements.get(id) ?? null };
  }

  it("names the canvas and describes it by the text alternative and the help text", () => {
    const doc = fakeDoc();
    fillShell(doc);
    const canvas = doc.elements.get(CANVAS_ID)!;
    expect(canvas.attributes.get("aria-label")).toBe(voice.mapName());
    const described = (canvas.attributes.get("aria-describedby") ?? "").split(" ");
    expect(described).toEqual([SHELL_IDS.mapAlternative, SHELL_IDS.helpText]);
    for (const id of described) expect(doc.elements.has(id)).toBe(true);
  });

  it("makes the text alternative point to the Step_List", () => {
    const doc = fakeDoc();
    fillShell(doc);
    const alternative = doc.elements.get(SHELL_IDS.mapAlternative)!.textContent ?? "";
    expect(alternative).toBe(voice.mapAlternative());
    expect(alternative).toContain("step list");
  });

  it("shows the help text with the keys and the taps", () => {
    const doc = fakeDoc();
    fillShell(doc);
    const help = doc.elements.get(SHELL_IDS.helpText)!.textContent ?? "";
    expect(help).toBe(voice.helpText());
    expect(help).toMatch(/Arrow keys/);
    expect(help).toMatch(/tap/);
  });

  it("names the three regions from the voice layer", () => {
    const doc = fakeDoc();
    fillShell(doc);
    expect(doc.elements.get(REGION_IDS.choosers)!.attributes.get("aria-label")).toBe(
      voice.regionLabel("choosers"),
    );
    expect(doc.elements.get(REGION_IDS.steps)!.attributes.get("aria-label")).toBe(
      voice.regionLabel("steps"),
    );
    expect(doc.elements.get(REGION_IDS.map)!.attributes.get("aria-label")).toBe(
      voice.regionLabel("map"),
    );
  });
});
