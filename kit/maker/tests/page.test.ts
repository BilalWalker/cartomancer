// The page shell: landmarks, theme, words from the voice file, layout, build.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { build } from "vite";
import { describe, expect, it } from "vitest";
import { palette } from "../src/palette.js";
import { applyTheme, themeVariables } from "../src/theme.js";
import {
  applyEditing,
  applyPageText,
  applyView,
  EDITING_WIDTH,
  editingWidthQuery,
  layoutFor,
  tabAfterKey,
  wireTabs,
} from "../src/ui/page.js";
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

describe("side-by-side layout rules", () => {
  const wide = /@media \(min-width: 1100px\) \{([\s\S]*?)\n\}\n/.exec(css)?.[1] ?? "";

  it("puts the editor left and the scrolling column with Try it right from 1100 px", () => {
    expect(wide).not.toBe("");
    expect(wide).toMatch(/#page-main\s*\{[^}]*display:\s*grid/);
    expect(wide).toMatch(/#page-main\s*\{[^}]*grid-template-columns:\s*minmax\(0, 1fr\) 22rem/);
    expect(wide).toMatch(/#editor\s*\{[^}]*grid-column:\s*1/);
    expect(wide).toMatch(/#side-column\s*\{[^}]*grid-column:\s*2/);
    expect(wide).toMatch(/#side-column\s*\{[^}]*overflow-y:\s*auto/);
    expect(wide).toMatch(/body\s*\{[^}]*height:\s*100vh/);
  });

  it("keeps the editor from shrinking below a usable size and Try it controls compact", () => {
    expect(wide).toMatch(/#editor-canvas\s*\{[^}]*min-height:\s*18rem/);
    expect(wide).toMatch(/#try-it\s*\{[^}]*grid-template-columns:\s*1fr 1fr/);
    expect(css).toMatch(/#try-canvas\s*\{[^}]*height:\s*40vh/);
  });

  it("leaves the stacked layout below 1100 px and puts the column in the page flow", () => {
    const before = css.slice(0, css.indexOf("@media (min-width: 1100px)"));
    expect(before).toMatch(/#page-main\s*\{[^}]*flex-direction:\s*column/);
    expect(before).toMatch(/#side-column\s*\{\s*display:\s*contents/);
  });

  it("has the side column around Try it, Details, Problems and Save", () => {
    const column = /<div id="side-column">[\s\S]*<\/div>\s*<\/main>/.exec(html)?.[0] ?? "";
    for (const id of ["try-it", "details", "problems", "save-panel"]) expect(column, id).toContain(`id="${id}"`);
    expect(column).not.toContain('id="editor"');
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

  it("layoutFor decides by the width alone, with 720 px as the first editing width", () => {
    expect(EDITING_WIDTH).toBe(720);
    for (const w of [0, 320, 375, 719, 719.5]) {
      expect(layoutFor(w), String(w)).toEqual({ editing: false, tools: false, note: true, tabs: true });
    }
    for (const w of [720, 721, 1099, 1100, 1920]) {
      expect(layoutFor(w), String(w)).toEqual({ editing: true, tools: true, note: false, tabs: false });
    }
  });

  it("main.ts takes the layout from layoutFor", () => {
    expect(mainText).toContain("layoutFor(window.innerWidth)");
  });

  it("the tabs are tabs of two panels", () => {
    expect(html).toMatch(/id="tab-draw"[^>]*aria-controls="editor"/);
    expect(html).toMatch(/id="tab-try"[^>]*aria-controls="try-it"/);
    expect(html).toMatch(/<section id="editor" role="tabpanel" aria-labelledby="tab-draw"/);
    expect(html).toMatch(/<section id="try-it" role="tabpanel" aria-labelledby="tab-try"/);
  });

  it("styles.css makes every target on a narrow screen 44 px", () => {
    expect(css).toMatch(/html\[data-editing="false"\] button,\s*html\[data-editing="false"\] select \{\s*min-height: 44px/);
  });

  it("styles.css makes text and number fields on a narrow screen 44 px high", () => {
    expect(css).toMatch(
      /html\[data-editing="false"\] input\[type="text"\],\s*html\[data-editing="false"\] input\[type="number"\] \{\s*min-height: 44px/,
    );
  });

  it("tabAfterKey moves with arrows, wraps, and ignores other keys", () => {
    expect(tabAfterKey("draw", "ArrowRight")).toBe("try");
    expect(tabAfterKey("try", "ArrowRight")).toBe("draw");
    expect(tabAfterKey("draw", "ArrowLeft")).toBe("try");
    expect(tabAfterKey("try", "ArrowLeft")).toBe("draw");
    expect(tabAfterKey("try", "Home")).toBe("draw");
    expect(tabAfterKey("draw", "End")).toBe("try");
    expect(tabAfterKey("draw", "a")).toBeNull();
  });

  it("wireTabs: click selects, arrow keys select and focus the other tab", () => {
    type Listener = (event: { key: string; preventDefault(): void }) => void;
    const make = () => {
      const listeners: Record<string, Listener> = {};
      return {
        listeners,
        focused: 0,
        setAttribute: () => undefined,
        focus() {
          this.focused += 1;
        },
        addEventListener: (type: string, listener: Listener) => void (listeners[type] = listener),
      };
    };
    const draw = make();
    const tryTab = make();
    const chosen: string[] = [];
    wireTabs({ draw, try: tryTab } as never, (view) => chosen.push(view));
    draw.listeners["click"]!({ key: "", preventDefault: () => undefined });
    let prevented = 0;
    draw.listeners["keydown"]!({ key: "ArrowRight", preventDefault: () => void (prevented += 1) });
    tryTab.listeners["keydown"]!({ key: "ArrowLeft", preventDefault: () => void (prevented += 1) });
    tryTab.listeners["keydown"]!({ key: "x", preventDefault: () => void (prevented += 1) });
    expect(chosen).toEqual(["draw", "try", "draw"]);
    expect(prevented).toBe(2);
    expect(tryTab.focused).toBe(1);
    expect(draw.focused).toBe(1);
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

describe("page icon", () => {
  it("links the icon in the public folder by a relative path", () => {
    expect(html).toContain('<link rel="icon" type="image/svg+xml" href="./favicon.svg" />');
    const icon = readFileSync(fileURLToPath(new URL("../public/favicon.svg", import.meta.url)), "utf8");
    expect(icon.startsWith("<svg")).toBe(true);
    expect(icon).toContain('viewBox="0 0 32 32"');
  });
});

describe("the look the four pages share", () => {
  const SERIF = /font-family:\s*"Iowan Old Style", "Palatino Linotype", Palatino, "Book Antiqua", Georgia, serif/;
  const body = (selector: string): string => new RegExp(`(?:^|\\n)${selector} \\{([^}]*)\\}`).exec(css)?.[1] ?? "";

  it("puts one link back to the landing page before the heading, with its word from the voice file", () => {
    const link = html.indexOf('<a id="home-link" href="../" data-text="homeLink"></a>');
    expect(link).toBeGreaterThan(-1);
    expect(link).toBeLessThan(html.indexOf("<h1"));
    expect(html.match(/href="\.\.\//g)).toHaveLength(1);
    expect(pageText.homeLink).toBe("Cartomancer");
  });

  it("sets the name of the site in a serif of the system and draws its mark, a turned card, before it", () => {
    expect(body("#home-link")).toMatch(SERIF);
    const mark = body("#home-link::before");
    expect(mark).toMatch(/transform:\s*rotate\(-9deg\)/);
    expect(mark).toMatch(/border-bottom:\s*4px solid var\(--maker-focus\)/);
    expect(css).not.toMatch(/@font-face/);
  });

  it("writes the title of a panel and the name of the page as labels in small spaced capitals", () => {
    const labels = [...css.matchAll(/\{[^}]*text-transform:\s*uppercase[^}]*\}/g)].map((m) => m[0]);
    expect(labels.length).toBeGreaterThanOrEqual(2);
    for (const label of labels) {
      expect(label).toMatch(/letter-spacing:\s*0\.1\d?em/);
      expect(label).toMatch(/font-weight:\s*700/);
      expect(label).toMatch(/font-size:\s*0\.75rem/);
    }
  });

  it("tells a dialog from the editor by a line in the page colour and a bar in the accent, with no blur", () => {
    expect(css).toContain("box-shadow: 0 0 0 3px var(--maker-page)");
    expect(css).toContain("border-top: 4px solid var(--maker-accent)");
    expect(css).not.toMatch(/box-shadow:\s*0 \d+px \d+px/);
    expect(css).not.toMatch(/blur\(/);
  });

  it("sets no CSS order, so the Tab order is the order of the page", () => {
    const rules = css.replace(/\/\*[\s\S]*?\*\//g, "");
    expect(rules).not.toMatch(/[;{\s]order\s*:/);
  });

  it("uses the ink, the bone and the amber of the landing page for the page, the text and the accent", () => {
    expect(palette.page).toBe("#12181c");
    expect(palette.ink).toBe("#efe9dc");
    expect(palette.accent).toBe("#f2b655");
    expect(palette.onAccent).toBe("#1a1408");
    // What is drawn on the map keeps its colours.
    expect(palette.canvasGround).toBe("#f1ecdc");
    expect(palette.blue).toBe("#0b4fb3");
  });
});
