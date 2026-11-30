import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { HELP_TEXT, HELP_TITLE, helpText } from "../src/ui/help.js";
import { helpKeyboard, helpTitle } from "../src/voice.js";

const html = readFileSync(fileURLToPath(new URL("../index.html", import.meta.url)), "utf8");

function helpSectionText(): string {
  const match = /<section id="help"[^>]*>([\s\S]*?)<\/section>/.exec(html);
  if (match === null) throw new Error("no #help section");
  const body = match[1] ?? "";
  return body.replace(/<h2>[\s\S]*?<\/h2>/, "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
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

  it("is the same text as the #help section of index.html", () => {
    expect(helpSectionText()).toBe(helpKeyboard());
    expect(html).toContain(`<h2>${helpTitle()}</h2>`);
  });
});
