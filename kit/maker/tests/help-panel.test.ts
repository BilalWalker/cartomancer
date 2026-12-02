// The help panel and the first-visit hint, with stub elements.

import { describe, expect, it } from "vitest";
import { KEY_TABLE } from "../src/keys.js";
import type { AutosaveStorage } from "../src/model/autosave.js";
import { FIRST_VISIT_KEY, mountFirstVisitHint, mountHelpPanel } from "../src/ui/help-panel.js";
import type { HelpElement } from "../src/ui/help-panel.js";
import {
  firstVisitHint,
  helpKeyLine,
  helpLimits,
  helpRows,
  helpSections,
  helpToolIds,
  helpToolText,
} from "../src/voice.js";
import { emptyDocument } from "./generators.js";

class El implements HelpElement {
  textContent: string | null = null;
  children: El[] = [];
  constructor(readonly tag: string) {}
  append(...kids: unknown[]): void {
    this.children.push(...(kids as El[]));
  }
  all(): string[] {
    return [this.textContent ?? "", ...this.children.flatMap((c) => c.all())].filter((t) => t !== "");
  }
}

class Listener {
  handlers = new Map<string, (event: never) => void>();
  hidden = false;
  addEventListener(type: string, fn: (event: never) => void): void {
    this.handlers.set(type, fn);
  }
  fire(type: string, event: object = {}): void {
    this.handlers.get(type)?.(event as never);
  }
}

class Focusable extends Listener {
  focused = 0;
  focus(): void {
    this.focused += 1;
  }
}

function setup(withOpener = true) {
  const box = new Listener();
  const closeButton = new Focusable();
  const opener = new Focusable();
  const canvas = new Focusable();
  let body: El[] = [];
  const panel = mountHelpPanel({
    box,
    body: { replaceChildren: (...kids: unknown[]) => void (body = kids as El[]) },
    closeButton,
    document: { createElement: (tag) => new El(tag) },
    activeElement: () => (withOpener ? opener : null),
    fallbackFocus: () => canvas.focus(),
  });
  const text = (): string[] => body.flatMap((e) => e.all());
  return { box, closeButton, opener, canvas, panel, text };
}

const words = (lines: readonly string[]): number => lines.join(" ").split(/\s+/).filter((w) => w !== "").length;

describe("help text", () => {
  it("has at most 150 words for each Tool", () => {
    for (const id of helpToolIds) expect(words(helpToolText[id]), id).toBeLessThanOrEqual(150);
  });

  it("explains each wired Tool", () => {
    expect([...helpToolIds]).toEqual(["select", "road", "place", "area", "block"]);
    for (const id of helpToolIds) expect(helpToolText[id].length, id).toBeGreaterThan(0);
  });

  it("states the ten limits of Requirement 26", () => {
    expect(helpLimits).toHaveLength(10);
  });
});

describe("help panel", () => {
  it("starts closed and shows every Tool text, every limit and every key when open", () => {
    const t = setup();
    expect(t.box.hidden).toBe(true);
    t.panel.open();
    expect(t.box.hidden).toBe(false);
    const shown = t.text();
    for (const id of helpToolIds) for (const line of helpToolText[id]) expect(shown, line).toContain(line);
    for (const line of helpLimits) expect(shown, line).toContain(line);
    for (const row of helpRows) expect(shown, row.keys.join()).toContain(helpKeyLine(row));
  });

  it("lists every key of the key table", () => {
    const t = setup();
    const keyLines = helpSections().find((s) => s.heading === "Keys")!.lines.join("\n");
    for (const row of KEY_TABLE) expect(keyLines, row.combo).toContain(row.combo);
    expect(t.text().join("\n")).toContain("Ctrl+Shift+Z");
  });

  it("moves focus to Close on open and returns it to the opener on Close", () => {
    const t = setup();
    t.panel.open();
    expect(t.closeButton.focused).toBe(1);
    t.closeButton.fire("click");
    expect(t.panel.isOpen).toBe(false);
    expect(t.box.hidden).toBe(true);
    expect(t.opener.focused).toBe(1);
  });

  it("closes on Escape and returns focus, and ignores other keys", () => {
    const t = setup();
    t.panel.open();
    t.box.fire("keydown", { key: "a" });
    expect(t.panel.isOpen).toBe(true);
    t.box.fire("keydown", { key: "Escape" });
    expect(t.panel.isOpen).toBe(false);
    expect(t.opener.focused).toBe(1);
  });

  it("opening twice keeps the first opener; without one the fallback gets the focus", () => {
    const t = setup(false);
    t.panel.open();
    t.panel.open();
    t.panel.close();
    expect(t.canvas.focused).toBe(1);
    t.panel.close();
    expect(t.canvas.focused).toBe(1);
  });
});

class Store implements AutosaveStorage {
  items = new Map<string, string>();
  refuse = false;
  getItem(key: string): string | null {
    return this.items.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    if (this.refuse) throw new Error("no");
    this.items.set(key, value);
  }
  removeItem(key: string): void {
    this.items.delete(key);
  }
}

describe("first-visit hint", () => {
  const line = () => ({ textContent: "Ready." as string | null });

  it("shows once for an empty map, and not on the next visit", () => {
    const store = new Store();
    const a = line();
    expect(mountFirstVisitHint({ storage: store, line: a, document: emptyDocument() }).shown).toBe(true);
    expect(a.textContent).toBe(firstVisitHint);
    expect(store.items.has(FIRST_VISIT_KEY)).toBe(true);
    const b = line();
    expect(mountFirstVisitHint({ storage: store, line: b, document: emptyDocument() }).shown).toBe(false);
    expect(b.textContent).toBe("Ready.");
  });

  it("does not show for a map that has items, and does not use up the first visit", () => {
    const store = new Store();
    const doc = { ...emptyDocument(), places: [{ id: "p1", name: "A", category: "shop", x: 1, y: 1 }] };
    const a = line();
    expect(mountFirstVisitHint({ storage: store, line: a, document: doc }).shown).toBe(false);
    expect(store.items.size).toBe(0);
  });

  it("still shows when storage refuses the write", () => {
    const store = new Store();
    store.refuse = true;
    const a = line();
    expect(mountFirstVisitHint({ storage: store, line: a, document: emptyDocument() }).shown).toBe(true);
    expect(a.textContent).toBe(firstVisitHint);
  });
});
