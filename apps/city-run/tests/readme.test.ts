import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const appDir = fileURLToPath(new URL("../", import.meta.url));
const repoDir = fileURLToPath(new URL("../../../", import.meta.url));
const readmePath = appDir + "README.md";

function readme(): string {
  return readFileSync(readmePath, "utf8");
}

describe("README.md", () => {
  it("exists", () => {
    expect(existsSync(readmePath)).toBe(true);
  });

  it("names only npm scripts that exist in package.json", () => {
    const pkg = JSON.parse(readFileSync(appDir + "package.json", "utf8")) as { scripts: Record<string, string> };
    const named = [...readme().matchAll(/npm run ([a-z0-9:-]+)/g)].map((m) => m[1]);
    expect(named.length).toBeGreaterThan(0);
    for (const name of named) expect(pkg.scripts, `npm run ${name}`).toHaveProperty(name);
    expect(readme()).toContain("npm test");
    expect(pkg.scripts).toHaveProperty("test");
  });

  it("names repository paths that exist", () => {
    const tokens = [...readme().matchAll(/`([^`\s]+)`/g)].map((m) => m[1]).filter((t) => t.includes("/"));
    const paths = tokens.filter((t) => !t.startsWith("dist") && !t.startsWith("http"));
    expect(paths).toContain("src/palette.ts");
    expect(paths).toContain("src/voice.ts");
    expect(paths).toContain("docs/hook-log.md");
    expect(paths).toContain("maps/city.map.json");
    for (const p of paths) {
      const base = p.startsWith("kit/") || p.startsWith(".kiro/") ? repoDir : appDir;
      expect(existsSync(base + p), p).toBe(true);
    }
  });

  it("mentions the kit changes, the test query and make-map", () => {
    const text = readme();
    for (const k of ["K1", "K2", "K3", "K4"]) expect(text).toContain(k);
    expect(text).toContain("?test");
    expect(text).toContain("make-map");
  });
});
