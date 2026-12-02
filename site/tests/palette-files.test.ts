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

  it("has no font-face rule and no font file", () => {
    const rule = "@font" + "-face";
    const fontFile = /\.(woff2?|ttf|otf|eot)$/i;
    const files = walk(siteRoot);
    for (const file of files) {
      const name = rel(file);
      expect(fontFile.test(name), `font file site/${name}`).toBe(false);
      if (/\.(css|html|ts)$/i.test(name) && !name.startsWith("tests/")) {
        expect(readFileSync(file, "utf8").includes(rule), `font-face rule in site/${name}`).toBe(false);
      }
    }
  });
});
