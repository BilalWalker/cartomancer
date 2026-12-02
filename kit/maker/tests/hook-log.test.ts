import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const hooksFolder = new URL("../../.kiro/hooks/", import.meta.url);
const log = readFileSync(new URL("../docs/hook-log.md", import.meta.url), "utf8");

describe("hook log", () => {
  const hookFiles = readdirSync(hooksFolder).filter((name) => name.endsWith(".json"));

  it("finds the kit hooks", () => {
    expect(hookFiles.length).toBeGreaterThan(0);
  });

  for (const file of hookFiles) {
    it(`has an entry for ${file}`, () => {
      expect(log).toContain(`## ${file}`);
    });
  }

  it("records the runs as manual", () => {
    expect(log).toContain("manual");
  });
});
