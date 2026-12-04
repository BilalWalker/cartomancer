import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  BUILD_STEPS,
  buildSite,
  listFiles,
  type CommandRunner,
} from "../../scripts/build-site";

const INDEX = `<!doctype html><html><head><script type="module" src="./assets/app.js"></script>
<link rel="stylesheet" href="./assets/app.css"></head><body><a href="../maker/">Maker</a></body></html>`;

let root: string;

function write(path: string, text: string): void {
  mkdirSync(join(path, ".."), { recursive: true });
  writeFileSync(path, text);
}

/** Fake runner: writes a small dist/ in the folder it is asked to build. */
function fakeRunner(failIn?: string): CommandRunner {
  return (_command, cwd) => {
    if (failIn && cwd.split("\\").join("/").endsWith(failIn)) return 1;
    write(join(cwd, "dist", "index.html"), INDEX);
    write(join(cwd, "dist", "assets", "app.js"), "export {};");
    write(join(cwd, "dist", "assets", "app.css"), "body{}");
    return 0;
  };
}

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "build-site-"));
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

describe("buildSite", () => {
  it("assembles the page at the root and the apps below it", () => {
    const result = buildSite({ root, run: fakeRunner() });
    expect(result.ok).toBe(true);
    for (const entry of ["index.html", "city-run/index.html", "room-finder/index.html", "maker/index.html"]) {
      expect(existsSync(join(root, "dist-site", entry))).toBe(true);
    }
    expect(result.files).toContain("assets/app.js");
    expect(result.files).toContain("city-run/assets/app.js");
  });

  it("builds the four projects in order", () => {
    const seen: string[] = [];
    const run: CommandRunner = (command, cwd) => {
      seen.push(cwd);
      return fakeRunner()(command, cwd);
    };
    buildSite({ root, run });
    expect(seen).toEqual(BUILD_STEPS.map((s) => join(root, s.dir)));
  });

  it("names the failing build, returns not ok and leaves no dist-site", () => {
    const lines: string[] = [];
    const result = buildSite({ root, run: fakeRunner("kit/maker"), log: (l) => lines.push(l) });
    expect(result.ok).toBe(false);
    expect(result.failed).toBe("maker");
    expect(result.message).toContain("maker");
    expect(lines.some((l) => l.includes("Build failed: maker"))).toBe(true);
    expect(existsSync(join(root, "dist-site"))).toBe(false);
  });

  it("removes a dist-site left by an earlier run when a build fails", () => {
    expect(buildSite({ root, run: fakeRunner() }).ok).toBe(true);
    const result = buildSite({ root, run: fakeRunner("apps/room-finder") });
    expect(result.ok).toBe(false);
    expect(existsSync(join(root, "dist-site"))).toBe(false);
  });

  it("fails when a build exits 0 but writes no index.html", () => {
    const run: CommandRunner = () => 0;
    const result = buildSite({ root, run });
    expect(result.ok).toBe(false);
    expect(result.failed).toBe("City Run");
    expect(existsSync(join(root, "dist-site"))).toBe(false);
  });

  it("fails with the build name when the runner throws", () => {
    const run: CommandRunner = () => {
      throw new Error("no npm");
    };
    const result = buildSite({ root, run });
    expect(result.ok).toBe(false);
    expect(result.message).toContain("no npm");
    expect(existsSync(join(root, "dist-site"))).toBe(false);
  });

  it("gives the same file set on a second run", () => {
    const first = buildSite({ root, run: fakeRunner() });
    const second = buildSite({ root, run: fakeRunner() });
    expect(second.files).toEqual(first.files);
    expect(listFiles(join(root, "dist-site"))).toEqual(first.files);
  });
});

const SOURCE_ATTRIBUTE = /\b(?:src|href)\s*=\s*["']([^"']*)["']/gi;

function badReferences(html: string): string[] {
  const bad: string[] = [];
  for (const match of html.matchAll(SOURCE_ATTRIBUTE)) {
    const value = (match[1] ?? "").trim();
    if (value.startsWith("/") || /^[a-z][a-z0-9+.-]*:/i.test(value)) bad.push(value);
  }
  return bad;
}

describe("built index.html files", () => {
  it("the checker flags a leading slash and a scheme", () => {
    expect(badReferences('<script src="/a.js"></script>')).toEqual(["/a.js"]);
    expect(badReferences('<link href="https://x.test/a.css">')).toEqual(["https://x.test/a.css"]);
    expect(badReferences('<a href="//x.test/">x</a>')).toEqual(["//x.test/"]);
    expect(badReferences(INDEX)).toEqual([]);
  });

  it("have no src or href starting with a slash or a scheme", () => {
    const realOut = fileURLToPath(new URL("../../dist-site", import.meta.url));
    let dir = realOut;
    if (!existsSync(join(realOut, "index.html"))) {
      buildSite({ root, run: fakeRunner() });
      dir = join(root, "dist-site");
    }
    // Requirement 16.2 as amended (owner decision 4): the landing page may hold one address
    // with a scheme, the repository link of its footer. A page built before that link has none.
    const REPOSITORY = "https://github.com/BilalWalker/cartomancer";
    for (const entry of ["index.html", "city-run/index.html", "room-finder/index.html", "maker/index.html"]) {
      const html = readFileSync(join(dir, entry), "utf8");
      const allowed = entry === "index.html" ? [REPOSITORY] : [];
      expect(badReferences(html).filter((value) => !allowed.includes(value)), entry).toEqual([]);
      if (entry === "index.html") expect(badReferences(html).length).toBeLessThanOrEqual(1);
    }
  });
});
