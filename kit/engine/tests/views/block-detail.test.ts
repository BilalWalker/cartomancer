import { describe, expect, it } from "vitest";
import type { EngineMap, Route } from "../../src/types.js";
import {
  DEFAULT_BLOCK_DETAIL,
  drawRaisedBlocks,
  roofRimInset,
  type RaisedBlock,
  type ResolvedBlockDetail,
} from "../../src/views/block-drawing.js";
import { RecordingCanvas } from "../../src/views/recording-canvas.js";
import { DEFAULT_STYLE, resolveStyle } from "../../src/views/style.js";
import { TiltedView } from "../../src/views/tilted-view.js";
import { isViewError } from "../../src/views/view-errors.js";
import { groundView, insideConvex, paintedPaths, raisedBlock } from "./helpers/block-detail-calls.js";
import { smallTown } from "./helpers/small-town.js";

const WINDOW = DEFAULT_STYLE.raisedBlockWindowColor;
const RIM = DEFAULT_STYLE.raisedBlockRoofRimColor;
const SHADOW = DEFAULT_STYLE.raisedBlockShadowColor;

function draw(blocks: RaisedBlock[], detail: Partial<ResolvedBlockDetail>, tilt = 35, zoom = 2): RecordingCanvas {
  const canvas = new RecordingCanvas();
  const notices = drawRaisedBlocks(canvas, blocks, groundView(tilt, 0, zoom), DEFAULT_STYLE, {
    ...DEFAULT_BLOCK_DETAIL,
    ...detail,
  });
  expect(notices).toEqual([]);
  return canvas;
}

function fillsOf(canvas: RecordingCanvas, color: string) {
  return paintedPaths(canvas).filter((p) => p.op === "fill" && p.color === color);
}

const tower = (height: number, size = 12) =>
  raisedBlock("b", { x: 0, y: -30, width: size, depth: size, rotationDegrees: 0, height });

describe("default colours of the new style keys", () => {
  it("keeps the old colours and gives a see-through shadow and a lighter rim", () => {
    expect(DEFAULT_STYLE.raisedBlockTopColor).toBe("#c9c2ae");
    expect(DEFAULT_STYLE.routeLineColor).toBe("#0b4fb3");
    expect(DEFAULT_STYLE.raisedBlockShadowColor).toMatch(/^#[0-9a-f]{6}[0-9a-f]{2}$/);
    const lightness = (hex: string): number =>
      [1, 3, 5].reduce((sum, at) => sum + parseInt(hex.slice(at, at + 2), 16), 0);
    expect(lightness(DEFAULT_STYLE.raisedBlockRoofRimColor)).not.toBe(lightness(DEFAULT_STYLE.raisedBlockTopColor));
  });

  it("takes a map's colour for each new key, and the default with one notice for a bad one", () => {
    const good = resolveStyle({
      colors: { raisedBlockWindow: "#112233", raisedBlockRoofRim: "#abc", raisedBlockShadow: "#00000080" },
      lineStyles: {},
    });
    expect(good.notices).toEqual([]);
    expect(good.resolved.raisedBlockWindowColor).toBe("#112233");
    expect(good.resolved.raisedBlockRoofRimColor).toBe("#abc");
    expect(good.resolved.raisedBlockShadowColor).toBe("#00000080");
    const bad = resolveStyle({ colors: { raisedBlockShadow: "dark" }, lineStyles: {} });
    expect(bad.resolved.raisedBlockShadowColor).toBe(DEFAULT_STYLE.raisedBlockShadowColor);
    expect(bad.notices).toHaveLength(1);
    expect(bad.notices[0]!.message).toContain('"raisedBlockShadow"');
  });
});

describe("windows option", () => {
  it("draws one row per 4 world units of height on each visible side face", () => {
    const canvas = draw([tower(12)], { windows: true });
    const rows = fillsOf(canvas, WINDOW);
    const sides = fillsOf(canvas, DEFAULT_STYLE.raisedBlockSideColor);
    expect(sides.length).toBeGreaterThan(0);
    expect(rows).toHaveLength(sides.length * 3);
  });

  it("rounds the row count down", () => {
    const canvas = draw([tower(11.9)], { windows: true });
    const sides = fillsOf(canvas, DEFAULT_STYLE.raisedBlockSideColor);
    expect(fillsOf(canvas, WINDOW)).toHaveLength(sides.length * 2);
  });

  it("draws no row on a block under 4 world units high", () => {
    expect(fillsOf(draw([tower(3.9)], { windows: true }), WINDOW)).toHaveLength(0);
  });

  it("draws no row on a face under 6 CSS pixels wide", () => {
    // A 2 unit block at zoom 1 has side faces under 6 pixels wide.
    const canvas = draw([tower(20, 2)], { windows: true }, 35, 1);
    expect(fillsOf(canvas, DEFAULT_STYLE.raisedBlockSideColor).length).toBeGreaterThan(0);
    expect(fillsOf(canvas, WINDOW)).toHaveLength(0);
  });

  it("keeps every mark inside its face", () => {
    const canvas = draw([tower(20)], { windows: true });
    let face = paintedPaths(canvas)[0]!.subpaths[0]!;
    let marks = 0;
    for (const painted of paintedPaths(canvas)) {
      if (painted.op !== "fill") continue;
      if (painted.color === DEFAULT_STYLE.raisedBlockSideColor) face = painted.subpaths[0]!;
      if (painted.color !== WINDOW) continue;
      for (const mark of painted.subpaths) {
        for (const p of mark) {
          expect(insideConvex(face, p, 1e-6)).toBe(true);
          marks++;
        }
      }
    }
    expect(marks).toBeGreaterThan(0);
  });

  it("draws nothing extra when it is off", () => {
    expect(fillsOf(draw([tower(20)], {}), WINDOW)).toHaveLength(0);
  });
});

describe("roofRim option", () => {
  it("strokes one rim in the rim colour on the roof, after the roof fill", () => {
    const canvas = draw([tower(12)], { roofRim: true });
    const painted = paintedPaths(canvas);
    const rims = painted.filter((p) => p.op === "stroke" && p.color === RIM);
    expect(rims).toHaveLength(1);
    const roof = painted.find((p) => p.op === "fill" && p.color === DEFAULT_STYLE.raisedBlockTopColor)!;
    expect(rims[0]!.index).toBeGreaterThan(roof.index);
    for (const p of rims[0]!.subpaths[0]!) expect(insideConvex(roof.subpaths[0]!, p, 1e-6)).toBe(true);
  });

  it("insets by 1 world unit, or by a quarter of the shorter side when that is less", () => {
    const base = { x: 0, y: 0, rotationDegrees: 0 } as const;
    expect(roofRimInset(raisedBlock("a", { ...base, width: 20, depth: 8, height: 5 }).prop)).toBe(1);
    expect(roofRimInset(raisedBlock("b", { ...base, width: 20, depth: 2, height: 5 }).prop)).toBe(0.5);
    expect(roofRimInset(raisedBlock("c", { ...base, width: 4, depth: 30, height: 5 }).prop)).toBe(1);
  });

  it("draws no rim on a roof under 6 CSS pixels in its shorter extent", () => {
    const canvas = draw([tower(12, 2)], { roofRim: true }, 35, 1);
    expect(fillsOf(canvas, DEFAULT_STYLE.raisedBlockTopColor)).toHaveLength(1);
    expect(paintedPaths(canvas).filter((p) => p.color === RIM)).toHaveLength(0);
  });

  it("keeps the roof colour on the roof fill and draws no rim when it is off", () => {
    const canvas = draw([tower(12)], {});
    expect(fillsOf(canvas, DEFAULT_STYLE.raisedBlockTopColor)).toHaveLength(1);
    expect(paintedPaths(canvas).filter((p) => p.color === RIM)).toHaveLength(0);
  });
});

describe("shadow option", () => {
  it("draws one shadow per block, all before the first wall or roof", () => {
    const blocks = [
      raisedBlock("a", { x: -10, y: -30, width: 8, depth: 8, rotationDegrees: 0, height: 10 }),
      raisedBlock("b", { x: 10, y: -30, width: 8, depth: 8, rotationDegrees: 20, height: 6 }),
    ];
    const canvas = draw(blocks, { shadow: true });
    const painted = paintedPaths(canvas);
    const shadows = painted.filter((p) => p.op === "fill" && p.color === SHADOW);
    expect(shadows).toHaveLength(2);
    const firstBlockFill = painted.find(
      (p) =>
        p.op === "fill" &&
        (p.color === DEFAULT_STYLE.raisedBlockTopColor || p.color === DEFAULT_STYLE.raisedBlockSideColor),
    )!;
    for (const shadow of shadows) expect(shadow.index).toBeLessThan(firstBlockFill.index);
  });

  it("draws no shadow for a block of height 0", () => {
    const blocks = [tower(0), raisedBlock("c", { x: 20, y: -30, width: 8, depth: 8, rotationDegrees: 0, height: 5 })];
    expect(fillsOf(draw(blocks, { shadow: true }), SHADOW)).toHaveLength(1);
  });

  it("draws no shadow when it is off", () => {
    expect(fillsOf(draw([tower(12)], {}), SHADOW)).toHaveLength(0);
  });

  it("is drawn by the tilted view before the route line", () => {
    const map: EngineMap = {
      ...smallTown(),
      props: [{ id: "h1", kind: "building", x: 30, y: 12, width: 10, height: 10, rotationDegrees: 0 }],
    };
    const route: Route = {
      parts: [{ roadId: "r1", direction: "forward", start: { x: 0, y: 0 }, end: { x: 100, y: 0 } }],
      lengthWorldUnits: 100,
      destination: { placeId: "p1" },
    };
    const make = (blockDetail?: { shadow: boolean }): RecordingCanvas => {
      const view = TiltedView.create(map, { blockDetail });
      if (isViewError(view)) throw new Error(view.message);
      const canvas = new RecordingCanvas();
      view.draw(canvas, { position: { x: 0, y: 0, headingDegrees: 0 }, remainingRoute: route }, 0);
      return canvas;
    };
    const on = paintedPaths(make({ shadow: true }));
    const shadows = on.filter((p) => p.op === "fill" && p.color === SHADOW);
    expect(shadows).toHaveLength(1);
    const routeLine = on.find((p) => p.color === DEFAULT_STYLE.routeLineColor);
    expect(routeLine).toBeDefined();
    expect(shadows[0]!.index).toBeLessThan(routeLine!.index);
    expect(paintedPaths(make()).filter((p) => p.color === SHADOW)).toHaveLength(0);
  });
});
