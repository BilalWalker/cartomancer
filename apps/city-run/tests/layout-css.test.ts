import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const css = readFileSync(new URL("../src/styles.css", import.meta.url), "utf8");

/** The text of the first rule block that starts with `selector`, or "". */
function rule(source: string, selector: string): string {
  const start = source.indexOf(selector + " {");
  if (start < 0) return "";
  return source.slice(start, source.indexOf("}", start) + 1);
}

describe("small phone layout", () => {
  const phone = css.slice(css.indexOf("@media (max-width: 480px)"));

  it("has a phone rule that shortens the main view so the touch buttons fit", () => {
    expect(css).toContain("@media (max-width: 480px)");
    expect(rule(phone, "  #main-view-section")).toMatch(/height:\s*min\(\d+vh/);
  });

  it("draws the minimap frame round, like the view inside it", () => {
    expect(rule(css, "#minimap")).toMatch(/border-radius:\s*50%/);
  });
});
