import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const srcDir = fileURLToPath(new URL("../src", import.meta.url));

function listFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...listFiles(full));
    else out.push(full);
  }
  return out;
}

const sources = listFiles(srcDir).map((file) => ({
  name: relative(srcDir, file).split("\\").join("/"),
  text: readFileSync(file, "utf8"),
}));

const clockAllowed = new Set(["frame-loop.ts", "main.ts"]);
const clockUses: RegExp[] = [
  /\bDate\.now\b/,
  /\bnew\s+Date\b/,
  /\bperformance\.now\b/,
  /\bsetTimeout\b/,
];

describe("clock isolation", () => {
  it("finds source files to scan", () => {
    expect(sources.length).toBeGreaterThan(0);
  });

  it("uses no system clock outside frame-loop.ts and main.ts", () => {
    const offenders: string[] = [];
    for (const { name, text } of sources) {
      if (clockAllowed.has(name)) continue;
      for (const pattern of clockUses) {
        if (pattern.test(text)) offenders.push(`${name}: ${pattern.source}`);
      }
    }
    expect(offenders).toEqual([]);
  });
});
