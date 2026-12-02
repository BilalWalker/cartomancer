import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const readme = readFileSync(new URL("../README.md", import.meta.url), "utf8");
const pkg = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")) as {
  scripts: Record<string, string>;
};

describe("README", () => {
  for (const name of Object.keys(pkg.scripts)) {
    it(`mentions the script ${name}`, () => {
      const forms = name === "test" ? ["npm test", "npm run test"] : [`npm run ${name}`];
      expect(forms.some((form) => readme.includes(form))).toBe(true);
    });
  }

  it("mentions both shipped maps", () => {
    expect(readme).toContain("apps/city-run/maps/city.map.json");
    expect(readme).toContain("apps/room-finder/maps/clinic.map.json");
  });
});
