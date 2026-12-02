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

describe("no copies of City Run code", () => {
  it("does not define its own tilt angle in site/src", () => {
    const literal = "TILT_ANGLE_DEGREES" + " = 50";
    for (const file of walk(join(siteRoot, "src"))) {
      const name = relative(siteRoot, file).split(sep).join("/");
      expect(readFileSync(file, "utf8").includes(literal), `site/${name} copies the tilt angle`).toBe(false);
    }
  });
});
