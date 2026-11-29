import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { Engine } from "@kit/index.js";
import { cityMapText } from "../src/city-map-text.js";

const mapPath = fileURLToPath(new URL("../maps/city.map.json", import.meta.url));

describe("maps/city.map.json", () => {
  it("equals the builder output (run `npm run make-map` when it differs)", () => {
    expect(readFileSync(mapPath, "utf8")).toBe(cityMapText());
  });

  it("is accepted by Engine.loadMap", () => {
    const engine = new Engine();
    const result = engine.loadMap(readFileSync(mapPath, "utf8"));
    expect("errors" in result).toBe(false);
  });
});
