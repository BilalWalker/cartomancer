// Builds the page into a temporary folder and checks that the output is
// static, relative and self-contained. Needs no server and no network.
import { mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { build } from "vite";

const APP_ROOT = fileURLToPath(new URL("..", import.meta.url));

function listFiles(folder: string): string[] {
  const found: string[] = [];
  for (const name of readdirSync(folder)) {
    const full = join(folder, name);
    if (statSync(full).isDirectory()) found.push(...listFiles(full));
    else found.push(full);
  }
  return found;
}

// The SVG namespace name is an identifier, not a request.
function withoutNamespaces(text: string): string {
  return text.replaceAll("http://www.w3.org/2000/svg", "").replaceAll("http://www.w3.org/1999/xlink", "");
}

describe("static build", () => {
  let outDir = "";
  let files: string[] = [];

  beforeAll(async () => {
    outDir = mkdtempSync(join(tmpdir(), "room-finder-build-"));
    await build({ root: APP_ROOT, logLevel: "silent", build: { outDir, emptyOutDir: true } });
    files = listFiles(outDir);
  }, 60_000);

  afterAll(() => {
    if (outDir !== "") rmSync(outDir, { recursive: true, force: true });
  });

  it("writes index.html with relative asset paths only", () => {
    const html = readFileSync(join(outDir, "index.html"), "utf8");
    const refs = [...html.matchAll(/(?:src|href)="([^"]+)"/g)].map((m) => m[1] ?? "");
    expect(refs.length).toBeGreaterThan(0);
    // Task 10.4: one address is the folder above (the link back to the landing page).
    // Before it every address had to begin with "./". Every asset still does.
    expect(refs.filter((ref) => ref === "../")).toHaveLength(1);
    for (const ref of refs.filter((r) => r !== "../")) {
      expect(ref.startsWith("./"), `not relative: ${ref}`).toBe(true);
    }
  });

  it("copies the page icon beside index.html and links it by a relative path", () => {
    const icon = files.find((file) => file === join(outDir, "favicon.svg"));
    expect(icon).toBeDefined();
    expect(readFileSync(icon ?? "", "utf8").startsWith("<svg")).toBe(true);
    const code = files.filter((file) => file.endsWith(".js")).map((file) => readFileSync(file, "utf8")).join("\n");
    expect(code).toContain("./favicon.svg");
  });

  it("writes the floor plan picture as a file in the output", () => {
    const pictures = files.filter((file) => /clinic-floor-plan.*\.svg$/.test(file));
    expect(pictures.length).toBe(1);
    const text = readFileSync(pictures[0] ?? "", "utf8");
    expect(text.startsWith("<svg")).toBe(true);
  });

  it("points the code at the picture file by a relative path, not a data: URL", () => {
    const scripts = files.filter((file) => file.endsWith(".js"));
    const code = scripts.map((file) => readFileSync(file, "utf8")).join("\n");
    expect(code).toMatch(/clinic-floor-plan[^"'`]*\.svg/);
    expect(code).not.toMatch(/data:image\/svg/);
  });

  it("holds no absolute URL in the page, scripts or styles", () => {
    const texts = files.filter((file) => /\.(html|js|css)$/.test(file));
    expect(texts.length).toBeGreaterThan(0);
    for (const file of texts) {
      const text = withoutNamespaces(readFileSync(file, "utf8"));
      expect(text, file).not.toMatch(/https?:\/\//);
      expect(text, file).not.toMatch(/(?:src|href)="\//);
      expect(text, file).not.toMatch(/url\(\s*["']?\//);
    }
  });
});
