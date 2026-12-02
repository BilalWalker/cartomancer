import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { Engine } from "@kit/index.js";
import { lakeLine } from "../src/core/lake-line.js";
import { noWay } from "../../apps/city-run/src/voice.js";
import { bend } from "../../apps/city-run/src/city-layout.js";

// The middle of City Run's lake: (150, 450) on its grid plan, moved with the town's bend.
const LAKE_POINT = bend(150, 450);

const text = readFileSync(new URL("../../apps/city-run/maps/city.map.json", import.meta.url), "utf8");
const engine = new Engine();
engine.loadMap(text);
const map = JSON.parse(text) as { nodes: { x: number; y: number }[] };

describe("lakeLine on the City Run map", () => {
  it("gives the lake line for a point in the lake", () => {
    const line = lakeLine(engine, LAKE_POINT, "That spot is closed.");
    expect(line).toBe(noWay("lake", "That spot is closed."));
    expect(line).toContain("The lake disagrees.");
  });

  it("gives nothing for a point on a road", () => {
    const node = map.nodes[0]!;
    expect(lakeLine(engine, { x: node.x, y: node.y }, "x")).toBeUndefined();
  });

  it("gives nothing when no map is loaded", () => {
    expect(lakeLine(new Engine(), LAKE_POINT, "x")).toBeUndefined();
  });
});
