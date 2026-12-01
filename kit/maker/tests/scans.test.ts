// Source scans: kit imports and clock use in Pure_Code.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { extname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const makerRoot = fileURLToPath(new URL("..", import.meta.url));
const skippedDirs = new Set(["node_modules", "dist", "test-results", "playwright-report"]);

function listFiles(dir: string): string[] {
  if (!existsSync(dir)) return [];
  const found: string[] = [];
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) {
      if (!skippedDirs.has(name)) found.push(...listFiles(full));
    } else {
      found.push(full);
    }
  }
  return found;
}

function rel(file: string): string {
  return relative(makerRoot, file).split("\\").join("/");
}

const codeExtensions = new Set([".ts", ".tsx", ".js", ".mjs", ".cjs"]);

describe("scans", () => {
  it("source files import the kit only through @kit/index.js or @starter/*", () => {
    const files = listFiles(join(makerRoot, "src")).filter((f) => codeExtensions.has(extname(f)));
    const pattern = /(?:from\s+|import\s*\(\s*|import\s+)["']([^"']+)["']/g;
    const offences: string[] = [];
    for (const file of files) {
      const text = readFileSync(file, "utf8");
      for (const match of text.matchAll(pattern)) {
        const spec = match[1];
        const kitLike =
          spec.startsWith("@kit") ||
          spec.startsWith("@starter") ||
          /(^|\/)(engine|starter|kit)(\/|$)/.test(spec);
        if (!kitLike) continue;
        if (spec === "@kit/index.js") continue;
        if (spec.startsWith("@starter/")) continue;
        offences.push(`${rel(file)}: ${spec}`);
      }
    }
    expect(offences).toEqual([]);
  });

  it("Pure_Code under src/model/ reads no clock and no storage", () => {
    const files = listFiles(join(makerRoot, "src", "model")).filter((f) =>
      codeExtensions.has(extname(f)),
    );
    const banned: Array<[string, RegExp]> = [
      ["Date.now", /\bDate\s*\.\s*now\b/],
      ["new Date", /\bnew\s+Date\b/],
      ["performance.now", /\bperformance\s*\.\s*now\b/],
      ["setTimeout", /\bsetTimeout\b/],
      ["localStorage", /\blocalStorage\b/],
    ];
    const offences: string[] = [];
    for (const file of files) {
      const text = readFileSync(file, "utf8");
      for (const [label, re] of banned) {
        if (re.test(text)) offences.push(`${rel(file)}: ${label}`);
      }
    }
    expect(offences).toEqual([]);
  });
});
