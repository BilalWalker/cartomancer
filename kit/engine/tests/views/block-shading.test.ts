// Walls lit by the sun: the detail option, the light of each wall of a
// footprint, the shaded colour, and what `drawRaisedBlocks` fills.

import { describe, expect, it } from "vitest";
import type { PropData } from "../../src/types.js";
import {
  blockDetailKey,
  DEFAULT_BLOCK_DETAIL,
  drawRaisedBlocks,
  resolveBlockDetail,
  shadeColor,
  SHADOW_DIRECTION,
  SUN_DIRECTION,
  WALL_LIGHT_STEPS,
  wallLights,
  type RaisedBlock,
} from "../../src/views/block-drawing.js";
import { createCamera } from "../../src/views/camera.js";
import { RecordingCanvas } from "../../src/views/recording-canvas.js";
import { DEFAULT_STYLE } from "../../src/views/style.js";
import type { TiltedGroundView } from "../../src/views/tilted-ground.js";
import { isViewError } from "../../src/views/view-errors.js";

function view(rotationDegrees = 20): TiltedGroundView {
  const camera = createCamera({ centerX: 0, centerY: 0, zoom: 2, rotationDegrees, viewportWidth: 400, viewportHeight: 300 });
  if (isViewError(camera)) throw new Error(camera.message);
  return { camera, tiltAngleDegrees: 45 };
}

function blockOf(id: string, x: number, y: number, size: number, height: number, extra: Partial<PropData> = {}): RaisedBlock {
  const prop: PropData = { id, kind: "building", x, y, width: size, height: size, rotationDegrees: 0, ...extra };
  return { id, ground: { x, y }, prop, height };
}

const BLOCKS = [blockOf("a", 0, -30, 8, 10), blockOf("b", 20, -50, 8, 14), blockOf("c", -25, -45, 10, 6)];
const MIDDLE = WALL_LIGHT_STEPS / 2;

describe("the shading option", () => {
  it("is off by default, on only for `true`, and changes the cache key", () => {
    expect(resolveBlockDetail(undefined)).not.toHaveProperty("shading");
    expect(resolveBlockDetail({ shading: false })).not.toHaveProperty("shading");
    expect(resolveBlockDetail({ shading: true })).toMatchObject({ shading: true });
    expect(blockDetailKey(resolveBlockDetail({ shading: true }))).toBe("w0r0s0l1");
    expect(blockDetailKey(resolveBlockDetail({ shadow: true, outline: false, roadShapes: true, shading: true }))).toBe("w0r0s1o0p1l1");
  });
});

describe("the light of the walls of a footprint", () => {
  // A square with its walls facing north, east, south and west (y grows down).
  const square = [
    { x: 0, y: 0 },
    { x: 10, y: 0 },
    { x: 10, y: 10 },
    { x: 0, y: 10 },
  ];

  it("is highest on the walls that face the sun and lowest on those that face away", () => {
    // The shadows fall to the south-east, and the sun is in the north-west, a little to the west.
    expect(SHADOW_DIRECTION.x).toBeGreaterThan(0);
    expect(SHADOW_DIRECTION.y).toBeGreaterThan(0);
    expect(SUN_DIRECTION.x).toBeLessThan(SUN_DIRECTION.y);
    expect(SUN_DIRECTION.y).toBeLessThan(0);
    expect(Math.hypot(SUN_DIRECTION.x, SUN_DIRECTION.y)).toBeCloseTo(1, 12);
    const [north, east, south, west] = wallLights(square) as [number, number, number, number];
    // All four sides differ: west is brightest, then north, then south, and east is darkest.
    expect(west).toBeGreaterThan(north);
    expect(north).toBeGreaterThan(MIDDLE);
    expect(south).toBeLessThan(MIDDLE);
    expect(east).toBeLessThan(south);
  });

  it("does not depend on the order of the corners", () => {
    const turned = [...square].reverse();
    // Reversed, wall i runs between the same two corners as wall 2 - i did.
    const lights = wallLights(square);
    const back = wallLights(turned);
    expect([back[2], back[1], back[0], back[3]]).toEqual(lights);
  });

  it("gives a wall square to the sun the top step, one square away the bottom, and a bare point the middle", () => {
    // A square turned so that wall 0 looks straight at the sun and wall 2 straight away.
    const along = { x: -SUN_DIRECTION.y, y: SUN_DIRECTION.x };
    const corner = (a: number, s: number) => ({ x: along.x * a + SUN_DIRECTION.x * s, y: along.y * a + SUN_DIRECTION.y * s });
    const facing = [corner(-5, 5), corner(5, 5), corner(5, -5), corner(-5, -5)];
    const lights = wallLights(facing);
    expect(lights[0]).toBe(WALL_LIGHT_STEPS);
    expect(lights[2]).toBe(0);
    expect(wallLights([{ x: 1, y: 1 }, { x: 1, y: 1 }])).toEqual([MIDDLE, MIDDLE]);
  });
});

describe("a shaded colour", () => {
  it("is the colour itself at the middle step, lighter above and darker below", () => {
    expect(shadeColor("#808080", MIDDLE)).toBe("#808080");
    const light = parseInt(shadeColor("#808080", WALL_LIGHT_STEPS).slice(1, 3), 16);
    const dark = parseInt(shadeColor("#808080", 0).slice(1, 3), 16);
    expect(light).toBeGreaterThan(0x80);
    expect(dark).toBeLessThan(0x80);
    expect(shadeColor("#abc", MIDDLE)).toBe("#aabbcc");
    expect(shadeColor("#ffffff", WALL_LIGHT_STEPS)).toBe("#ffffff");
    expect(shadeColor("#000000", 0)).toBe("#000000");
  });

  it("leaves a colour it cannot read as it is", () => {
    for (const other of ["red", "rgb(1, 2, 3)", "#12", ""]) expect(shadeColor(other, 0)).toBe(other);
  });
});

describe("raised blocks with shading", () => {
  const fills = (detail = DEFAULT_BLOCK_DETAIL, blocks = BLOCKS, v = view()) => {
    const rec = new RecordingCanvas();
    expect(drawRaisedBlocks(rec, blocks, v, DEFAULT_STYLE, detail)).toEqual([]);
    return rec;
  };

  it("draws the same shapes, the same roofs, and walls in shades of the wall colour", () => {
    const plain = fills();
    const lit = fills(resolveBlockDetail({ shading: true }));
    const path = (rec: RecordingCanvas): unknown[][] =>
      rec.getCalls().filter((c) => c.op === "moveTo" || c.op === "lineTo").map((c) => c.args);
    expect(path(lit)).toEqual(path(plain));
    const plainColours = plain.findCalls("fill").map((c) => c.state.fillColor);
    const litColours = lit.findCalls("fill").map((c) => c.state.fillColor);
    expect(litColours).toHaveLength(plainColours.length);
    const steps = Array.from({ length: WALL_LIGHT_STEPS + 1 }, (_, i) => shadeColor(DEFAULT_STYLE.raisedBlockSideColor, i));
    let walls = 0;
    plainColours.forEach((colour, i) => {
      if (colour === DEFAULT_STYLE.raisedBlockSideColor) {
        walls += 1;
        expect(steps).toContain(litColours[i]);
      } else {
        expect(litColours[i]).toBe(colour);
      }
    });
    expect(walls).toBeGreaterThanOrEqual(BLOCKS.length);
    // A block seen from a corner shows two walls: they do not have one colour.
    expect(new Set(litColours.filter((c) => steps.includes(c as string))).size).toBeGreaterThan(1);
  });

  it("keeps the light on a wall when the camera turns: the sun stays in the sky", () => {
    // One block alone, with its own wall colour, seen from two sides that both show its north wall.
    const block = [blockOf("solo", 0, -30, 10, 12, { sideColor: "#808080", color: "#c0c0c0" })];
    const northLight = shadeColor("#808080", wallLights([{ x: -5, y: -35 }, { x: 5, y: -35 }, { x: 5, y: -25 }, { x: -5, y: -25 }])[0]!);
    for (const turn of [150, 210]) {
      const colours = fills(resolveBlockDetail({ shading: true }), block, view(turn)).findCalls("fill").map((c) => c.state.fillColor);
      expect(colours, String(turn)).toContain(northLight);
    }
  });

  it("shades a block's own wall colour, and leaves a named colour alone", () => {
    const own = fills(resolveBlockDetail({ shading: true }), [blockOf("own", 0, -30, 10, 12, { sideColor: "tomato", color: "#c0c0c0" })]);
    expect(own.findCalls("fill").map((c) => c.state.fillColor)).toContain("tomato");
  });
});
