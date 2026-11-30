import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const readme = readFileSync(fileURLToPath(new URL("../README.md", import.meta.url)), "utf8");
const pkg = JSON.parse(readFileSync(fileURLToPath(new URL("../package.json", import.meta.url)), "utf8")) as {
  scripts: Record<string, string>;
};

describe("README", () => {
  it("mentions every script in package.json", () => {
    const missing = Object.keys(pkg.scripts).filter((name) => !readme.includes(`npm run ${name}`) && !(name === "test" && readme.includes("npm test")));
    expect(missing).toEqual([]);
  });
});
