// The page shell: landmarks, theme, words from the voice file, layout, build.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { build } from "vite";
import { describe, expect, it } from "vitest";
import { palette } from "../src/palette.js";
import { applyTheme, themeVariables } from "../src/theme.js";
import { applyEditing, applyPageText, applyView, editingWidthQuery } from "../src/ui/page.js";
import type { TextTarget } from "../src/ui/page.js";
import { pageText } from "../src/voice.js";

const root = fileURLToPath(new URL("..", import.meta.url));
const html = readFileSync(fileURLToPath(new URL("../index.html", import.meta.url)), "utf8");
const css = readFileSync(fileURLToPath(new URL("../src/styles.css", import.meta.url)), "utf8");
const mainText = readFileSync(fileURLToPath(new URL("../src/main.ts", import.meta.url)), "utf8");

// The build runs once while the file is collected, so no test body pays for it.
const buildResult = await build({
  root,
  configFile: fileURLToPath(new URL("../vite.config.ts", import.meta.url)),
  logLevel: "silent",
  build: { write: false },
});

function ids(attribute: string): string[] {
  return [...html.matchAll(new RegExp(`${attribute}="([^"]+)"`, "g"))].map((m) => m[1]!);
}

describe("page landmarks", () => {
  it("sets the language and has the landmarks", () => {
    expect(html).toMatch(/<html[^>]*\slang="en"/);
    expect(html).toMatch(/<header[\s>]/);
    expect(html).toMatch(/<main[\s>]/);
    expect(html).toMatch(/<footer[\s>]/);
    expect(html).toMatch(/role="toolbar"/);
  });

  it("has the six header buttons inside the header", () => {
    const header = /<header[\s\S]*?<\/header>/.exec(html)?.[0] ?? "";
    for (const id of ["btn-new", "btn-open", "btn-save", "btn-undo", "btn-redo", "btn-help"]) {
      expect(header, id).toContain(`id="${id}"`);
    }
  });

  it("has the editor canvas, Details and Problems inside main", () => {
    const main = /<main[\s\S]*?<\/main>/.exec(html)?.[0] ?? "";
    for (const id of ["editor-canvas", "details", "problems"]) expect(main, id).toContain(`id="${id}"`);
  });

  it("has a status line with role status and a hidden Try_It region that holds its own canvas and live region", () => {
    expect(html).toMatch(/<p id="status-line" role="status"/);
    const region = /<section id="try-it"[^>]*\shidden>[\s\S]*?<\/section>/.exec(html)?.[0] ?? "";
    expect(region).not.toBe("");
    for (const id of ["try-canvas", "try-start", "try-destination", "try-mode", "try-flat", "try-tilted", "try-fit", "try-guidance", "try-message", "try-live"]) {
      expect(region, id).toContain(`id="${id}"`);
    }
  });

  it("styles.css shows the Try_It region in the Try tab and hides it in the Draw tab at narrow widths", () => {
    expect(css).toContain('html[data-editing="false"][data-view="draw"] #try-it');
  });

  it("styles.css lets the hidden attribute hide every panel that sets display: flex", () => {
    for (const id of ["details", "problems", "save-panel", "try-it"]) {
      const rule = new RegExp(`${id}\\[hidden\\][^{]*\\{[^}]*display:\\s*none`);
      expect(css, id).toMatch(rule);
    }
  });
});

describe("theme and styles", () => {
  it("sets every palette colour as a custom property", () => {
    const set = new Map<string, string>();
    applyTheme({ style: { setProperty: (n, v) => void set.set(n, v) } });
    expect(set.size).toBe(Object.keys(palette).length);
    expect(Object.fromEntries(set)).toEqual(themeVariables());
  });

  it("styles.css uses only custom properties the theme sets, and no colour literal", () => {
    const known = new Set(Object.keys(themeVariables()));
    const used = [...css.matchAll(/var\((--[\w-]+)\)/g)].map((m) => m[1]!);
    expect(used.length).toBeGreaterThan(0);
    for (const name of used) expect(known.has(name), name).toBe(true);
    expect(css).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    expect(css).not.toMatch(/\b(?:rgb|rgba|hsl|hsla)\(/);
  });

  it("has the three layouts, 44 px touch targets and visible focus", () => {
    expect(css).toContain("(min-width: 1100px)");
    expect(css).toContain('html[data-editing="false"]');
    expect(css).toMatch(/pointer: coarse[\s\S]*44px/);
    expect(css).toContain(":focus-visible");
  });
});

describe("page text comes from the voice file", () => {
  it("has no words in the body outside tags", () => {
    const body = (/<body[\s\S]*<\/body>/.exec(html)?.[0] ?? "").replace(/<script[\s\S]*?<\/script>/g, "");
    const text = body.replace(/<[^>]*>/g, "").trim();
    expect(text).toBe("");
  });

  it("uses only keys the voice file knows, and every key it knows is used", () => {
    const used = new Set([...ids("data-text"), ...ids("data-label")]);
    for (const key of used) expect(key in pageText, key).toBe(true);
    const unused = Object.keys(pageText).filter((k) => !used.has(k));
    expect(unused).toEqual([]);
  });

  it("keeps the page title equal to the voice title", () => {
    expect(/<title>([^<]*)<\/title>/.exec(html)?.[1]).toBe(pageText.title);
  });

  it("applyPageText writes text and labels and reports unknown keys", () => {
    function fake(dataset: Record<string, string>): TextTarget & { attrs: Record<string, string> } {
      const attrs: Record<string, string> = {};
      return { dataset, textContent: null, attrs, setAttribute: (n, v) => void (attrs[n] = v) };
    }
    const a = fake({ text: "open" });
    const b = fake({ label: "tools" });
    const c = fake({ text: "nope" });
    const all = [a, b, c];
    const unknown = applyPageText(
      { querySelectorAll: (sel) => all.filter((e) => (sel === "[data-text]" ? "text" in e.dataset : "label" in e.dataset)) },
      pageText,
    );
    expect(a.textContent).toBe(pageText.open);
    expect(b.attrs["aria-label"]).toBe(pageText.tools);
    expect(c.textContent).toBeNull();
    expect(unknown).toEqual(["nope"]);
  });
});

describe("main.ts and index.html agree", () => {
  it("finds every element id that main.ts asks for", () => {
    const asked = [...mainText.matchAll(/(?:byId|button)\("([^"]+)"\)/g)].map((m) => m[1]!);
    expect(asked.length).toBeGreaterThan(30);
    const present = new Set([...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]!));
    expect(asked.filter((id) => !present.has(id))).toEqual([]);
  });
});

describe("layout wiring", () => {
  it("uses one matchMedia listener for the 720 px width", () => {
    expect(editingWidthQuery).toBe("(min-width:720px)");
    expect(mainText.match(/matchMedia\(/g)?.length).toBe(1);
  });

  it("applyEditing shows the note only on a narrow screen", () => {
    const html = { dataset: {} as Record<string, string | undefined> };
    const note = { hidden: true };
    applyEditing(html, note, false);
    expect(html.dataset["editing"]).toBe("false");
    expect(note.hidden).toBe(false);
    applyEditing(html, note, true);
    expect(html.dataset["editing"]).toBe("true");
    expect(note.hidden).toBe(true);
  });

  it("applyView marks the chosen tab", () => {
    const html = { dataset: {} as Record<string, string | undefined> };
    const tab = () => {
      const attrs: Record<string, string> = {};
      return { attrs, setAttribute: (n: string, v: string) => void (attrs[n] = v) };
    };
    const tabs = { draw: tab(), try: tab() };
    const line = { textContent: "" as string | null };
    applyView(html, tabs, line, "try");
    expect(html.dataset["view"]).toBe("try");
    expect(tabs.try.attrs["aria-selected"]).toBe("true");
    expect(tabs.draw.attrs["aria-selected"]).toBe("false");
  });
});

describe("build", () => {
  it("makes static files with relative paths and no absolute URL", () => {
    const outputs = (Array.isArray(buildResult) ? buildResult : [buildResult]).flatMap((r) =>
      "output" in r ? r.output : [],
    );
    const page = outputs.find((o) => o.fileName === "index.html");
    expect(page).toBeDefined();
    const text = String(page && "source" in page ? page.source : "");
    expect(text).not.toMatch(/(?:src|href)="(?:https?:)?\/\//);
    expect(text).not.toMatch(/(?:src|href)="\//);
    expect(text).toMatch(/src="\.\/assets\/[^"]+\.js"/);
    expect(text).toMatch(/href="\.\/assets\/[^"]+\.css"/);
    for (const o of outputs) {
      const body = "code" in o ? o.code : typeof o.source === "string" ? o.source : "";
      expect(body, o.fileName).not.toMatch(/url\(\s*["']?(?:https?:)?\/\//);
    }
  });
});
