// Pitched roofs on houses: the detail option, the height of the ridge, and
// what `drawRaisedBlocks` fills.

import { describe, expect, it } from "vitest";
import type { PropData } from "../../src/types.js";
import {
  blockDetailKey,
  DEFAULT_BLOCK_DETAIL,
  drawRaisedBlocks,
  resolveBlockDetail,
  ROOF_RISE_MAX,
  ROOF_RISE_SHARE,
  roofRise,
  shadeColor,
  WALL_LIGHT_STEPS,
  type RaisedBlock,
} from "../../src/views/block-drawing.js";
import { createCamera } from "../../src/views/camera.js";
import { RecordingCanvas } from "../../src/views/recording-canvas.js";
import { DEFAULT_STYLE } from "../../src/views/style.js";
import type { TiltedGroundView } from "../../src/views/tilted-ground.js";
import { projectTilted } from "../../src/views/tilted-projection.js";
import { isViewError } from "../../src/views/view-errors.js";

function view(rotationDegrees = 20): TiltedGroundView {
  const camera = createCamera({ centerX: 0, centerY: 0, zoom: 2, rotationDegrees, viewportWidth: 400, viewportHeight: 300 });
  if (isViewError(camera)) throw new Error(camera.message);
  return { camera, tiltAngleDegrees: 45 };
}

function blockOf(kind: string, width: number, depth: number, extra: Partial<PropData> = {}): RaisedBlock {
  const prop: PropData = { id: kind, kind, x: 0, y: -40, width, height: depth, rotationDegrees: 0, color: "#c06040", sideColor: "#e0d0b0", ...extra };
  return { id: kind, ground: { x: 0, y: -40 }, prop, height: 6 };
}

const ROOFS = resolveBlockDetail({ roofs: true });
const shades = (color: string): string[] => Array.from({ length: WALL_LIGHT_STEPS + 1 }, (_, i) => shadeColor(color, i));

describe("the roofs option", () => {
  it("is off by default, on only for `true`, and changes the cache key", () => {
    expect(resolveBlockDetail(undefined)).not.toHaveProperty("roofs");
    expect(resolveBlockDetail({ roofs: false })).not.toHaveProperty("roofs");
    expect(ROOFS).toMatchObject({ roofs: true });
    expect(blockDetailKey(ROOFS)).toBe("w0r0s0g1");
    expect(blockDetailKey(resolveBlockDetail({ shading: true, roofs: true }))).toBe("w0r0s0l1g1");
  });
});

describe("the height of a ridge", () => {
  const box = (w: number, d: number) => [
    { x: 0, y: 0 },
    { x: w, y: 0 },
    { x: w, y: d },
    { x: 0, y: d },
  ];

  it("is a share of the shorter side, whichever way the house lies, and never more than the cap", () => {
    expect(roofRise(box(10, 6))).toBeCloseTo(6 * ROOF_RISE_SHARE, 12);
    expect(roofRise(box(6, 10))).toBeCloseTo(6 * ROOF_RISE_SHARE, 12);
    expect(roofRise(box(60, 40))).toBe(ROOF_RISE_MAX);
    expect(roofRise(box(10, 6).slice(0, 3))).toBe(0);
  });
});

describe("raised blocks with pitched roofs", () => {
  const draw = (blocks: RaisedBlock[], detail = ROOFS, v = view()): RecordingCanvas => {
    const rec = new RecordingCanvas();
    expect(drawRaisedBlocks(rec, blocks, v, DEFAULT_STYLE, detail)).toEqual([]);
    return rec;
  };
  const fills = (rec: RecordingCanvas): string[] => rec.findCalls("fill").map((c) => c.state.fillColor);

  it("gives a house two slopes in shades of its roof colour and two gables in its wall colour, and no flat roof", () => {
    const house = [blockOf("house", 16, 10)];
    const flat = fills(draw(house, DEFAULT_BLOCK_DETAIL));
    const pitched = fills(draw(house));
    // Flat: the walls and one roof. Pitched: the same walls, then four faces instead of the one roof.
    expect(flat[flat.length - 1]).toBe("#c06040");
    expect(pitched.length).toBe(flat.length + 3);
    const roof = pitched.slice(flat.length - 1);
    const slopes = roof.filter((c) => shades("#c06040").includes(c));
    const gables = roof.filter((c) => c === "#e0d0b0");
    expect(slopes).toHaveLength(2);
    expect(gables).toHaveLength(2);
    // The two slopes face opposite ways, so they have different shades.
    expect(slopes[0]).not.toBe(slopes[1]);
  });

  it("puts the ridge along the longer side, at the wall height plus the rise", () => {
    for (const [width, depth] of [[16, 10], [10, 16]] as const) {
      const house = blockOf("house", width, depth);
      const rec = draw([house]);
      const points = rec
        .getCalls()
        .filter((c) => c.op === "moveTo" || c.op === "lineTo")
        .map((c) => ({ x: c.args[0] as number, y: c.args[1] as number }));
      const rise = Math.min(width, depth) * ROOF_RISE_SHARE;
      // The ridge ends are the middles of the two short sides.
      const ends = width >= depth ? [{ x: -width / 2, y: -40 }, { x: width / 2, y: -40 }] : [{ x: 0, y: -40 - depth / 2 }, { x: 0, y: -40 + depth / 2 }];
      for (const end of ends) {
        const want = projectTilted(end, 6 + rise, 45, view().camera);
        if (isViewError(want)) throw new Error(want.message);
        expect(points.some((p) => Math.abs(p.x - want.x) < 1e-6 && Math.abs(p.y - want.y) < 1e-6), `${width}x${depth}`).toBe(true);
      }
    }
  });

  it("leaves every other kind, and a house with no height, with a flat roof", () => {
    for (const block of [blockOf("building", 16, 10), blockOf("tower", 10, 10), { ...blockOf("house", 16, 10), height: 0 }]) {
      expect(fills(draw([block]))).toEqual(fills(draw([block], DEFAULT_BLOCK_DETAIL)));
    }
  });

  it("uses the style's colours for a house without colours of its own", () => {
    const plain = blockOf("house", 16, 10, { color: undefined, sideColor: undefined });
    const roof = fills(draw([plain]));
    expect(roof.filter((c) => shades(DEFAULT_STYLE.raisedBlockTopColor).includes(c)).length).toBeGreaterThanOrEqual(2);
    expect(roof.filter((c) => c === DEFAULT_STYLE.raisedBlockSideColor).length).toBeGreaterThanOrEqual(2);
  });

  it("strokes each roof face when the outline is on, and none when it is off", () => {
    const house = [blockOf("house", 16, 10)];
    const on = draw(house);
    expect(on.findCalls("stroke")).toHaveLength(on.findCalls("fill").length);
    const off = draw(house, resolveBlockDetail({ roofs: true, outline: false }));
    expect(off.findCalls("stroke")).toHaveLength(0);
  });
});
