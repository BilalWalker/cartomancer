import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const hooksDir = fileURLToPath(new URL("../../../kit/.kiro/hooks/", import.meta.url));
const logPath = fileURLToPath(new URL("../docs/hook-log.md", import.meta.url));

function hookNames(): string[] {
  const names: string[] = [];
  for (const file of readdirSync(hooksDir).filter((f) => f.endsWith(".json"))) {
    const parsed = JSON.parse(readFileSync(hooksDir + file, "utf8")) as { hooks: { name: string }[] };
    for (const hook of parsed.hooks) names.push(hook.name);
  }
  return names;
}

describe("docs/hook-log.md", () => {
  it("reads the two kit hook names", () => {
    expect(hookNames().sort()).toEqual(["check-map-file", "kit-tests-after-task"]);
  });

  it("has an entry heading for each kit hook", () => {
    const log = readFileSync(logPath, "utf8");
    const headings = log.split(/\r?\n/).filter((line) => line.startsWith("## "));
    for (const name of hookNames()) {
      expect(headings).toContain(`## ${name}`);
    }
  });
});
