import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { HELP_TEXT, HELP_TITLE, helpText } from "../src/ui/help.js";
import { helpKeyboard, helpTitle, helpTouch } from "../src/voice.js";

const html = readFileSync(fileURLToPath(new URL("../index.html", import.meta.url)), "utf8");

/** The plain text of the `<p class="...">` inside #help. */
function helpParagraph(className: string): string {
  const section = /<section id="help"[^>]*>([\s\S]*?)<\/section>/.exec(html);
  if (section === null) throw new Error("no #help section");
  const p = new RegExp(`<p class="${className}">([\\s\\S]*?)</p>`).exec(section[1] ?? "");
  if (p === null) throw new Error(`no p.${className} in #help`);
  return (p[1] ?? "").replace(/\s+/g, " ").trim();
}

describe("help text", () => {
  it("names the driving keys, the map key and the next-run key", () => {
    const text = helpText();
    for (const word of ["arrow keys", "W A S D", "Space", "M opens the map", "Escape", "Enter"]) {
      expect(text).toContain(word);
    }
  });

  it("comes from the voice layer", () => {
    expect(HELP_TEXT).toBe(helpKeyboard());
    expect(HELP_TITLE).toBe(helpTitle());
  });

  it("has both wordings in #help of index.html, the same as the voice layer", () => {
    expect(helpParagraph("help-keyboard")).toBe(helpKeyboard());
    expect(helpParagraph("help-touch")).toBe(helpTouch());
    expect(html).toContain(`<h2>${helpTitle()}</h2>`);
  });
});
