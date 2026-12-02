import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { Engine } from "@kit/index.js";
import { GROUND_PICTURE, WORLD_HEIGHT, WORLD_WIDTH, layout } from "../src/city-layout.js";
import { pointInPolygon } from "../src/driving/blocked.js";
import { driveStep, makeDriveWorld } from "../src/driving/world-step.js";
import type { Car } from "../src/driving/car.js";
import {
  GROUND_REF,
  GROUND_SCALE,
  ISLANDS,
  grassEdge,
  groundArtSvg,
  landEdge,
  pier,
  smoothClosedPath,
} from "../src/ground-art.js";
import { shoreTrees } from "../src/land.js";
import { NO_CONTROLS } from "../src/input/controls.js";
import { buildMap } from "../src/map-builder.js";
import { palette } from "../src/palette.js";

const svgPath = fileURLToPath(new URL("../assets/city-ground.svg", import.meta.url));
const svg = groundArtSvg(layout, palette);

describe("assets/city-ground.svg", () => {
  it("equals the generator output (run `npm run make-map` when it differs)", () => {
    expect(readFileSync(svgPath, "utf8")).toBe(svg);
  });

  it("is one svg element the size of the world over the picture scale, with the world as view box", () => {
    expect(svg.startsWith("<svg ")).toBe(true);
    expect(svg.trimEnd().endsWith("</svg>")).toBe(true);
    expect(svg.match(/<svg /g)?.length).toBe(1);
    expect(svg).toContain(`width="${WORLD_WIDTH / GROUND_SCALE}" height="${WORLD_HEIGHT / GROUND_SCALE}"`);
    expect(svg).toContain(`viewBox="0 0 ${WORLD_WIDTH} ${WORLD_HEIGHT}"`);
  });

  it("is self-contained: no script, no link, no text, no font and no outside reference", () => {
    for (const banned of ["<script", "<a ", "href", "<text", "font", "<image", "url(", "<style", "<foreignObject"]) {
      expect(svg.includes(banned)).toBe(false);
    }
    // The only address in it is the SVG namespace.
    expect(svg.match(/https?:\/\//g)).toEqual(["http://"]);
  });

  it("uses only colours of the palette's ground list, and no number that is not finite", () => {
    const allowed = new Set(Object.values(palette.ground));
    for (const colour of svg.match(/#[0-9a-fA-F]{3,8}/g) ?? []) expect(allowed.has(colour)).toBe(true);
    expect(/NaN|Infinity|undefined/.test(svg)).toBe(false);
  });

  it("is deterministic", () => {
    expect(groundArtSvg(layout, palette)).toBe(svg);
  });
});

describe("the land", () => {
  const land = landEdge();
  const grass = grassEdge();

  it("is the map file's background picture", () => {
    const map = buildMap(layout, palette);
    expect(map.backgroundPicture).toEqual({ ref: GROUND_REF, scale: GROUND_SCALE, opacity: 1 });
    expect(GROUND_PICTURE.ref).toBe(GROUND_REF);
    const engine = new Engine();
    expect("errors" in engine.loadMap(JSON.stringify(map))).toBe(false);
  });

  it("holds every street, place, building and tree, with the beach outside the grass", () => {
    for (const n of layout.nodes) expect(pointInPolygon(n, grass)).toBe(true);
    for (const p of layout.places) expect(pointInPolygon(p, grass)).toBe(true);
    for (const p of layout.props) {
      if (p.id.startsWith("island-tree-")) continue;
      // Shore trees stand on the beach; everything else stands on the grass.
      if (p.id.startsWith("shore-tree-")) {
        expect(pointInPolygon(p, land)).toBe(true);
        expect(pointInPolygon(p, grass)).toBe(false);
      } else {
        expect(pointInPolygon(p, grass)).toBe(true);
      }
    }
    for (const area of layout.blockedAreas) for (const p of area.polygon) expect(pointInPolygon(p, grass)).toBe(true);
    for (const p of grass) expect(pointInPolygon(p, land)).toBe(true);
  });

  it("stays inside the world with sea on every side", () => {
    for (const p of land) {
      expect(p.x).toBeGreaterThan(20);
      expect(p.x).toBeLessThan(WORLD_WIDTH - 20);
      expect(p.y).toBeGreaterThan(20);
      expect(p.y).toBeLessThan(WORLD_HEIGHT - 20);
    }
  });

  it("has a wider beach in the south than in the north", () => {
    const width = (i: number) => Math.hypot(land[i]!.x - grass[i]!.x, land[i]!.y - grass[i]!.y);
    // Point 6 is the middle of the north side, point 26 the middle of the south side.
    expect(land[6]!.y).toBeLessThan(WORLD_HEIGHT / 2);
    expect(land[26]!.y).toBeGreaterThan(WORLD_HEIGHT / 2);
    expect(width(26)).toBeGreaterThan(2.5 * width(6));
  });

  it("keeps the islands in the sea, clear of the land and inside the world", () => {
    expect(ISLANDS.length).toBe(2);
    for (const island of ISLANDS) {
      for (let k = 0; k < 16; k += 1) {
        const angle = (k / 16) * 2 * Math.PI;
        const p = { x: island.x + island.r * 1.25 * Math.cos(angle), y: island.y + island.r * 1.25 * Math.sin(angle) };
        expect(pointInPolygon(p, land)).toBe(false);
        expect(p.x).toBeGreaterThan(0);
        expect(p.x).toBeLessThan(WORLD_WIDTH);
        expect(p.y).toBeGreaterThan(0);
        expect(p.y).toBeLessThan(WORLD_HEIGHT);
      }
    }
  });

  it("plants trees along the whole shore and on both islands, so the map's extent reaches the shore", () => {
    const trees = shoreTrees();
    expect(new Set(trees.map((t) => t.id)).size).toBe(trees.length);
    expect(trees.filter((t) => t.id.startsWith("shore-tree-")).length).toBeGreaterThanOrEqual(12);
    ISLANDS.forEach((island, k) => {
      const onIsland = trees.filter((t) => t.id.startsWith(`island-tree-${k}-`));
      expect(onIsland.length).toBe(2);
      for (const t of onIsland) expect(Math.hypot(t.x - island.x, t.y - island.y)).toBeLessThan(island.r * 0.6);
    });
    for (const t of trees) expect(layout.props.some((p) => p.id === t.id)).toBe(true);
    // The box around all props comes within 30 units of the box around the shore on every side.
    const box = (points: { x: number; y: number }[]) => ({
      minX: Math.min(...points.map((p) => p.x)),
      maxX: Math.max(...points.map((p) => p.x)),
      minY: Math.min(...points.map((p) => p.y)),
      maxY: Math.max(...points.map((p) => p.y)),
    });
    const props = box(layout.props);
    const shore = box(land);
    expect(props.minX).toBeLessThan(shore.minX + 30);
    expect(props.maxX).toBeGreaterThan(shore.maxX - 30);
    expect(props.minY).toBeLessThan(shore.minY + 30);
    expect(props.maxY).toBeGreaterThan(shore.maxY - 30);
  });

  it("runs the pier from the land out into the sea", () => {
    const deck = pier();
    expect(pointInPolygon(deck.from, land)).toBe(true);
    expect(pointInPolygon(deck.to, land)).toBe(false);
    expect(Math.hypot(deck.to.x - deck.from.x, deck.to.y - deck.from.y)).toBeGreaterThan(60);
    expect(deck.to.y).toBeLessThan(WORLD_HEIGHT);
  });

  it("draws a closed smooth path through every point it is given", () => {
    const d = smoothClosedPath(land);
    expect(d.startsWith(`M${land[0]!.x} ${land[0]!.y}`)).toBe(true);
    expect(d.endsWith("Z")).toBe(true);
    expect(d.match(/C/g)?.length).toBe(land.length);
    for (const p of land) expect(d).toContain(`${p.x} ${p.y}`);
  });
});

describe("driving at the shore", () => {
  const engine = new Engine();
  engine.loadMap(JSON.stringify(buildMap(layout, palette)));
  const land = landEdge();
  const world = makeDriveWorld(engine.getMap()!, land);
  const GAS = { ...NO_CONTROLS, throttle: true };

  it("stops a car that drives off the beach, on the land, at speed 0", () => {
    // From the south end of the middle street, straight down the screen towards the sea.
    const south = layout.nodes.find((n) => n.id === "n-6-8")!;
    let car: Car = { x: south.x, y: south.y + 10, headingDegrees: 90, speed: 20 };
    expect(pointInPolygon(car, land)).toBe(true);
    let stopped = false;
    for (let i = 0; i < 2000 && !stopped; i += 1) {
      const next = driveStep(world, car, GAS, 16.67);
      if (next.speed === 0 && next.x === car.x && next.y === car.y) stopped = true;
      else car = next;
    }
    expect(stopped).toBe(true);
    expect(pointInPolygon(car, land)).toBe(true);
    // It reached the beach: it is beyond the grass.
    expect(pointInPolygon(car, grassEdge())).toBe(false);
  });

  it("does not hold a car back anywhere on the streets", () => {
    for (const n of layout.nodes) expect(pointInPolygon(n, land)).toBe(true);
  });

  it("leaves a world without a shore bounded by the extent only", () => {
    const open = makeDriveWorld(engine.getMap()!);
    expect(open.land).toBeUndefined();
    const south = layout.nodes.find((n) => n.id === "n-6-8")!;
    const start: Car = { x: south.x, y: south.y + 80, headingDegrees: 90, speed: 20 };
    expect(pointInPolygon(start, land)).toBe(false);
    expect(driveStep(open, start, GAS, 16.67).y).toBeGreaterThan(start.y);
  });
});
