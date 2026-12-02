import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const gitignorePath = fileURLToPath(new URL("../../.gitignore", import.meta.url));

function entries(): string[] {
  return readFileSync(gitignorePath, "utf8")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line !== "" && !line.startsWith("#"));
}

describe("root .gitignore", () => {
  it("ignores the site build output", () => {
    expect(entries()).toContain("dist-site/");
  });

  it("ignores the generated counts folder", () => {
    expect(entries()).toContain("site/src/generated/");
  });

  it("does not ignore .kiro", () => {
    const hits = entries().filter((line) => /^\/?\**\/?\.kiro(\/.*)?\/?$/.test(line));
    expect(hits).toEqual([]);
  });
});
