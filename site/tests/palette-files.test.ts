import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const siteRoot = fileURLToPath(new URL("..", import.meta.url));
const SKIP = new Set(["node_modules", "dist", "test-results", "playwright-report", "generated"]);

function walk(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    if (SKIP.has(name)) continue;
    const full = join(dir, name);
    if (statSync(full).isDirectory()) out.push(...walk(full));
    else out.push(full);
  }
  return out;
}

const rel = (file: string): string => relative(siteRoot, file).split(sep).join("/");

describe("site colour and font rules", () => {
  it("holds colour literals only in the palette file", () => {
    const literal = /#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})(?![0-9a-z_-])|\b(?:rgb|rgba|hsl|hsla)\s*\(/i;
    for (const file of walk(join(siteRoot, "src"))) {
      const name = rel(file);
      if (name === "src/core/palette.ts") continue;
      expect(literal.test(readFileSync(file, "utf8")), `colour literal in site/${name}`).toBe(false);
    }
  });

  // Owner decision 7 (criterion 13.9): the page may use font files shipped in
  // the repository under an open licence, each named in THIRD_PARTY.md. Before
  // that decision this test allowed no font file and no font-face rule at all.
  it("holds only the three font files of public/fonts, each with its licence beside it and its name in THIRD_PARTY.md", () => {
    const fontFile = /\.(woff2?|ttf|otf|eot)$/i;
    const fonts = walk(siteRoot)
      .map(rel)
      .filter((name) => fontFile.test(name))
      .sort();
    expect(fonts).toEqual([
      "public/fonts/Urbanist-ExtraBold.woff2",
      "public/fonts/WorkSans-Regular.woff2",
      "public/fonts/WorkSans-SemiBold.woff2",
    ]);
    const thirdParty = readFileSync(join(siteRoot, "..", "THIRD_PARTY.md"), "utf8");
    for (const family of ["Urbanist", "WorkSans"]) {
      const licence = readFileSync(join(siteRoot, "public", "fonts", `${family}-OFL.txt`), "utf8");
      expect(licence, family).toContain("SIL Open Font License, Version 1.1");
      expect(licence, family).toContain("SIL OPEN FONT LICENSE Version 1.1");
    }
    for (const font of fonts) expect(thirdParty, font).toContain(font.slice("public/fonts/".length));
    expect(thirdParty).toContain("SIL Open Font License 1.1");
  });

  it("has font-face rules in the style sheet only, and none that names another host", () => {
    const rule = "@font" + "-face";
    for (const file of walk(join(siteRoot, "src"))) {
      const name = rel(file);
      const text = readFileSync(file, "utf8");
      if (name !== "src/styles.css") expect(text.includes(rule), `font-face rule in site/${name}`).toBe(false);
    }
    const css = readFileSync(join(siteRoot, "src", "styles.css"), "utf8");
    const sources = [...css.matchAll(/src:\s*([^;]+);/g)].map((m) => m[1] ?? "");
    expect(sources).toHaveLength(3);
    for (const source of sources) expect(source).toMatch(/^url\("\/fonts\/[A-Za-z-]+\.woff2"\) format\("woff2"\)$/);
  });
});
