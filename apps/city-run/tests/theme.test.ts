import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { palette } from "../src/palette.js";
import { applyTheme, themeVariables } from "../src/theme.js";
import { contrast } from "./helpers/contrast.js";

const css = readFileSync(new URL("../src/styles.css", import.meta.url), "utf8");
const used = new Set([...css.matchAll(/var\((--[a-z0-9-]+)\)/g)].map((m) => m[1]!));

describe("theme variables", () => {
  const names = Object.keys(themeVariables(palette));

  it("maps hud keys to kebab-case names and adds the touch variables", () => {
    const vars = themeVariables(palette);
    expect(vars["--hud-text"]).toBe(palette.hud.text);
    expect(vars["--hud-text-muted"]).toBe(palette.hud.textMuted);
    expect(vars["--hud-button-text"]).toBe(palette.hud.buttonText);
    expect(vars["--hud-error-background"]).toBe(palette.hud.errorBackground);
    expect(vars["--hud-focus-ring"]).toBe(palette.hud.focusRing);
    expect(vars["--touch-button"]).toBe(palette.hud.button);
    expect(vars["--touch-button-text"]).toBe(palette.hud.buttonText);
    expect(names).toHaveLength(Object.keys(palette.hud).length + 2);
  });

  it("defines every variable that styles.css uses", () => {
    expect(used.size).toBeGreaterThan(0);
    for (const name of used) expect(names, name).toContain(name);
  });

  it("uses every variable it defines in styles.css", () => {
    for (const name of names) expect(used.has(name), name).toBe(true);
  });

  it("writes no hex, rgb or hsl colour in styles.css", () => {
    expect(css).not.toMatch(/#[0-9a-fA-F]{3,8}(?![\w-])/);
    expect(css).not.toMatch(/rgba?\(|hsla?\(/);
  });

  it("sets each variable once on the root", () => {
    const calls: Array<[string, string]> = [];
    applyTheme({ style: { setProperty: (n, v) => void calls.push([n, v]) } }, palette);
    expect(calls).toHaveLength(names.length);
    expect(Object.fromEntries(calls)).toEqual(themeVariables(palette));
  });

  it("keeps 4.5 to 1 for the text and background pairs the CSS combines", () => {
    const pairs: Array<[string, string]> = [
      ["text", "panel"],
      ["textMuted", "panel"],
      ["buttonText", "button"],
      ["errorText", "errorBackground"],
      // Since Night dispatch (task 19.1): text on the page has a colour of its own, apart from the panel.
      ["pageText", "page"],
      ["text", "raised"],
    ];
    for (const [text, background] of pairs) {
      expect(contrast(palette.hud[text]!, palette.hud[background]!), `${text} on ${background}`).toBeGreaterThanOrEqual(4.5);
    }
  });
});
