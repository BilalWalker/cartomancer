import { readdirSync, readFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

// Property 16: clock isolation. Only the frame loop and the entry point
// may read the clock or schedule timers. Validates: Requirements 10.6

const SRC_DIR = join(dirname(fileURLToPath(import.meta.url)), "..", "src");
const ALLOWED = new Set(["frame-loop.ts", "main.ts"]);

const FORBIDDEN: readonly RegExp[] = [
  /\bDate\s*\.\s*now\b/,
  /\bnew\s+Date\b/,
  /\bperformance\s*\.\s*now\b/,
  /\bsetTimeout\b/,
  /\bsetInterval\b/,
];

export function findForbidden(text: string): string[] {
  return FORBIDDEN.filter((p) => p.test(text)).map((p) => p.source);
}

function listFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...listFiles(full));
    else out.push(full);
  }
  return out;
}

describe("clock isolation", () => {
  it("scanner finds forbidden tokens in a sample and none in a clean one", () => {
    const dirty = "const a = Date.now();\nconst b = new Date();\nperformance.now();\nsetTimeout(f, 1);\nsetInterval(f, 1);";
    expect(findForbidden(dirty)).toHaveLength(FORBIDDEN.length);
    expect(findForbidden("const step = (now: number) => now + 1;")).toEqual([]);
  });

  it("finds source files to scan", () => {
    expect(listFiles(SRC_DIR).length).toBeGreaterThan(0);
  });

  it("no source file other than frame-loop.ts and main.ts reads the clock or sets timers", () => {
    const offenders: string[] = [];
    for (const file of listFiles(SRC_DIR)) {
      const rel = relative(SRC_DIR, file).split("\\").join("/");
      if (ALLOWED.has(rel)) continue;
      const found = findForbidden(readFileSync(file, "utf8"));
      if (found.length > 0) offenders.push(`${rel}: ${found.join(", ")}`);
    }
    expect(offenders).toEqual([]);
  });
});
