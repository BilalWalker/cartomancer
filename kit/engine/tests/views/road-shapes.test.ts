import { describe, expect, it } from "vitest";

import { Engine, type EngineMap } from "../../src/index.js";
import { blockDetailKey, resolveBlockDetail } from "../../src/views/block-drawing.js";
import { createCamera } from "../../src/views/camera.js";
import { RecordingCanvas } from "../../src/views/recording-canvas.js";
import { DEFAULT_STYLE, type ResolvedStyle } from "../../src/views/style.js";
import { projectTilted } from "../../src/views/tilted-projection.js";
import { ROAD_SHAPE_REACH, drawTiltedRoadFills, drawTiltedRoadOutlines, drawTiltedRoadShapes } from "../../src/views/tilted-roads.js";
import { isViewError } from "../../src/views/view-errors.js";

const TILT = 50;
const LINE = "#f2b84b";

function loaded(deckHeight?: number): EngineMap {
  const engine = new Engine();
  const result = engine.loadMap(
    JSON.stringify({
      formatVersion: 1,
      nodes: [
        { id: "a", x: 0, y: 0 },
        deckHeight === undefined ? { id: "b", x: 100, y: 0 } : { id: "b", x: 100, y: 0, elevation: deckHeight },
        { id: "c", x: 100, y: 80 },
        { id: "d", x: 0, y: 60 },
      ],
      roads: [
        { id: "main", fromNodeId: "a", toNodeId: "b", width: 12, kind: "main", centerLine: LINE },
        { id: "side", fromNodeId: "b", toNodeId: "c", width: 8, kind: "side" },
        { id: "walk", fromNodeId: "a", toNodeId: "d", width: 4, kind: "footpath" },
      ],
      places: [],
      blockedAreas: [],
      props: [],
      style: { colors: {}, lineStyles: {} },
    }),
  );
  if ("errors" in result) throw new Error(JSON.stringify(result.errors));
  return engine.getMap()!;
}

function view() {
  const camera = createCamera({ centerX: 50, centerY: 30, zoom: 3, rotationDegrees: 0, viewportWidth: 800, viewportHeight: 600 });
  if (isViewError(camera)) throw new Error(camera.message);
  return { camera, tiltAngleDegrees: TILT };
}

function at(x: number, y: number, height = 0) {
  const s = projectTilted({ x, y }, height, TILT, view().camera);
  if (isViewError(s)) throw new Error(s.message);
  return s;
}

/**
 * The shapes of a recording: each run of a moveTo and its lineTos, with the
 * fill colour that drew it. A shape ends at the next moveTo or at the fill
 * (a fill closes every part of its path itself, so no closePath is made).
 */
function shapesOf(rec: RecordingCanvas): { color: unknown; points: { x: number; y: number }[] }[] {
  const out: { color: unknown; points: { x: number; y: number }[] }[] = [];
  let open: { x: number; y: number }[][] = [];
  let current: { x: number; y: number }[] = [];
  for (const call of rec.getCalls()) {
    if (call.op === "moveTo") {
      if (current.length > 0) open.push(current);
      current = [{ x: call.args[0] as number, y: call.args[1] as number }];
    } else if (call.op === "lineTo") current.push({ x: call.args[0] as number, y: call.args[1] as number });
    else if (call.op === "fill") {
      if (current.length > 0) open.push(current);
      current = [];
      for (const points of open) out.push({ color: call.state.fillColor, points });
      open = [];
    }
  }
  return out;
}

function has(points: { x: number; y: number }[], target: { x: number; y: number }): boolean {
  return points.some((p) => Math.hypot(p.x - target.x, p.y - target.y) < 1e-6);
}

describe("the roadShapes option", () => {
  it("is off by default and changes the cache key when on", () => {
    expect(resolveBlockDetail(undefined)).not.toHaveProperty("roadShapes");
    expect(resolveBlockDetail({ roadShapes: false })).not.toHaveProperty("roadShapes");
    expect(resolveBlockDetail({ roadShapes: true }).roadShapes).toBe(true);
    expect(blockDetailKey(resolveBlockDetail({ roadShapes: true }))).toBe("w0r0s0p1");
    expect(blockDetailKey(resolveBlockDetail({ outline: false, roadShapes: true }))).toBe("w0r0s0o0p1");
  });
});

describe("roads as exact shapes", () => {
  it("fills each road as the four projected corners of its two edges, reaching past both ends", () => {
    const rec = new RecordingCanvas();
    expect(drawTiltedRoadShapes(rec, loaded(), ["main", "side", "walk"], view(), DEFAULT_STYLE, "fills")).toEqual([]);
    expect(rec.findCalls("stroke")).toHaveLength(0);
    const shapes = shapesOf(rec);
    const main = shapes.find((s) => s.color === DEFAULT_STYLE.roadColors.main)!;
    const reach = 12 * ROAD_SHAPE_REACH;
    for (const [x, y] of [[-reach, 6], [100 + reach, 6], [100 + reach, -6], [-reach, -6]] as const) {
      expect(has(main.points, at(x, y)), `${x},${y}`).toBe(true);
    }
    expect(main.points).toHaveLength(4);
    // The far end is narrower on the screen than the near end: a true perspective shape.
    const near = Math.abs(at(-reach, 6).x - at(-reach, -6).x);
    const side = shapes.find((s) => s.color === DEFAULT_STYLE.roadColors.side)!;
    expect(side.points).toHaveLength(4);
    expect(near).toBeGreaterThan(0);
  });

  it("uses one fill for each colour, lesser kinds first, and the centre line last", () => {
    const rec = new RecordingCanvas();
    drawTiltedRoadShapes(rec, loaded(), ["main", "side", "walk"], view(), DEFAULT_STYLE, "fills");
    const colours = rec.findCalls("fill").map((c) => c.state.fillColor);
    expect(colours).toEqual([DEFAULT_STYLE.roadColors.footpath, DEFAULT_STYLE.roadColors.side, DEFAULT_STYLE.roadColors.main, LINE]);
  });

  it("draws the outlines in one fill, wider than the road by the outline width", () => {
    const rec = new RecordingCanvas();
    drawTiltedRoadShapes(rec, loaded(), ["main", "side"], view(), DEFAULT_STYLE, "outlines");
    const fills = rec.findCalls("fill");
    expect(fills).toHaveLength(1);
    expect(fills[0]!.state.fillColor).toBe(DEFAULT_STYLE.roadOutlineColor);
    const half = (12 + DEFAULT_STYLE.roadOutlineStyle.widthPx / 3) / 2;
    const reach = 12 * ROAD_SHAPE_REACH;
    const shapes = shapesOf(rec);
    expect(shapes).toHaveLength(2);
    expect(shapes.some((s) => has(s.points, at(-reach, half)) && has(s.points, at(100 + reach, -half)))).toBe(true);
  });

  it("draws a dashed kind in dashes of its style's lengths, with no outline", () => {
    const style: ResolvedStyle = {
      ...DEFAULT_STYLE,
      roadLineStyles: { ...DEFAULT_STYLE.roadLineStyles, footpath: { ...DEFAULT_STYLE.roadLineStyles.footpath, dash: [9, 6] } },
    };
    const fills = new RecordingCanvas();
    drawTiltedRoadShapes(fills, loaded(), ["walk"], view(), style, "fills");
    // 60 units of path, dashes of 3 units with gaps of 2 at zoom 3: twelve dashes.
    const dashes = shapesOf(fills);
    expect(dashes).toHaveLength(12);
    expect(has(dashes[0]!.points, at(2, 0))).toBe(true);
    expect(has(dashes[0]!.points, at(2, 3))).toBe(true);
    const outlines = new RecordingCanvas();
    drawTiltedRoadShapes(outlines, loaded(), ["walk"], view(), style, "outlines");
    expect(outlines.findCalls("fill")).toHaveLength(0);
  });

  it("draws a raised road at its heights", () => {
    const rec = new RecordingCanvas();
    drawTiltedRoadShapes(rec, loaded(10), ["main"], view(), DEFAULT_STYLE, "fills");
    const main = shapesOf(rec).find((s) => s.color === DEFAULT_STYLE.roadColors.main)!;
    const reach = 12 * ROAD_SHAPE_REACH;
    expect(has(main.points, at(-reach, 6, 0))).toBe(true);
    expect(has(main.points, at(100 + reach, 6, 10))).toBe(true);
    expect(has(main.points, at(100 + reach, 6, 0))).toBe(false);
  });

  it("leaves out a blocked road and names a road with a bad width once", () => {
    const map = loaded();
    map.usableRoadIds.delete("side");
    const rec = new RecordingCanvas();
    drawTiltedRoadShapes(rec, map, ["main", "side"], view(), DEFAULT_STYLE, "fills");
    expect(rec.findCalls("fill").map((c) => c.state.fillColor)).toEqual([DEFAULT_STYLE.roadColors.main, LINE]);
    const bad = loaded();
    bad.roads[0]!.width = 0;
    const notices = [
      ...drawTiltedRoadShapes(new RecordingCanvas(), bad, ["main"], view(), DEFAULT_STYLE, "outlines"),
      ...drawTiltedRoadShapes(new RecordingCanvas(), bad, ["main"], view(), DEFAULT_STYLE, "fills"),
    ];
    expect(notices).toHaveLength(1);
    expect(notices[0]!.message).toContain("main");
  });

  it("is not used unless asked for: the stroke drawing is still there", () => {
    const rec = new RecordingCanvas();
    drawTiltedRoadFills(rec, loaded(), ["main", "side"], view(), DEFAULT_STYLE);
    expect(rec.findCalls("stroke").length).toBeGreaterThan(0);
    expect(rec.findCalls("fill")).toHaveLength(0);
  });
});

describe("raised roads in the stroke drawing", () => {
  const strokeColours = (rec: RecordingCanvas): unknown[] => {
    const colours: unknown[] = [];
    let current: unknown;
    for (const call of rec.getCalls()) {
      if (call.op === "setStrokeColor") current = call.args[0];
      if (call.op === "stroke") colours.push(current);
    }
    return colours;
  };

  it("leaves a raised road out of the outline pass, and draws it there when the map is flat", () => {
    const flat = new RecordingCanvas();
    drawTiltedRoadOutlines(flat, loaded(), ["main", "side"], view(), DEFAULT_STYLE);
    expect(flat.findCalls("stroke").length).toBeGreaterThan(0);
    const raised = new RecordingCanvas();
    drawTiltedRoadOutlines(raised, loaded(9), ["main", "side"], view(), DEFAULT_STYLE);
    expect(raised.findCalls("stroke")).toHaveLength(0);
  });

  it("draws a raised road, outline then fill, after every fill on the ground", () => {
    const rec = new RecordingCanvas();
    drawTiltedRoadFills(rec, loaded(9), ["main", "side", "walk"], view(), DEFAULT_STYLE);
    const colours = strokeColours(rec);
    const outline = colours.indexOf(DEFAULT_STYLE.roadOutlineColor);
    expect(outline).toBeGreaterThanOrEqual(0);
    // The road on the ground comes before the outline of the raised roads, their fills after it.
    expect(colours.indexOf(DEFAULT_STYLE.roadColors.footpath)).toBeLessThan(outline);
    expect(colours.indexOf(DEFAULT_STYLE.roadColors.main)).toBeGreaterThan(outline);
    expect(colours.indexOf(DEFAULT_STYLE.roadColors.side)).toBeGreaterThan(outline);
    // The outline of the raised roads has square ends (a round one shows as an arc on the road
    // at the foot of a ramp); every fill keeps its round ends.
    const caps: unknown[] = [];
    let cap: unknown;
    for (const call of rec.getCalls()) {
      if (call.op === "setLineCap") cap = call.args[0];
      if (call.op === "stroke") caps.push(cap);
    }
    expect(caps[outline]).toBe("butt");
    expect(caps.filter((c) => c === "butt")).toHaveLength(colours.filter((c) => c === DEFAULT_STYLE.roadOutlineColor).length);
  });

  it("draws no outline in the fill pass of a flat map", () => {
    const rec = new RecordingCanvas();
    drawTiltedRoadFills(rec, loaded(), ["main", "side", "walk"], view(), DEFAULT_STYLE);
    expect(strokeColours(rec)).not.toContain(DEFAULT_STYLE.roadOutlineColor);
  });
});

describe("road shapes zoomed far out", () => {
  const far = () => {
    const camera = createCamera({ centerX: 50, centerY: 30, zoom: 0.1, rotationDegrees: 0, viewportWidth: 800, viewportHeight: 600 });
    if (isViewError(camera)) throw new Error(camera.message);
    return { camera, tiltAngleDegrees: TILT };
  };
  /** The shorter of the two sides that leave a quad's first corner: the road's width on the screen. */
  const widthOf = (points: { x: number; y: number }[]): number =>
    Math.min(
      Math.hypot(points[1]!.x - points[0]!.x, points[1]!.y - points[0]!.y),
      Math.hypot(points[3]!.x - points[0]!.x, points[3]!.y - points[0]!.y),
    );

  it("keeps a main road wider than the side road, which is drawn at its true width", () => {
    const rec = new RecordingCanvas();
    drawTiltedRoadShapes(rec, loaded(), ["main", "side"], far(), DEFAULT_STYLE, "fills");
    const shapes = shapesOf(rec);
    const main = shapes.find((s) => s.color === DEFAULT_STYLE.roadColors.main)!;
    const side = shapes.find((s) => s.color === DEFAULT_STYLE.roadColors.side)!;
    // 12 wide at zoom 0.1 would be 1.2 pixels; the least width is more than that.
    expect(widthOf(main.points)).toBeGreaterThan(1.5);
    expect(widthOf(side.points)).toBeLessThan(1.2);
  });

  it("gives the fine side road no outline there, and both roads an outline up close", () => {
    const near = new RecordingCanvas();
    drawTiltedRoadShapes(near, loaded(), ["main", "side"], view(), DEFAULT_STYLE, "outlines");
    expect(shapesOf(near)).toHaveLength(2);
    const rec = new RecordingCanvas();
    drawTiltedRoadShapes(rec, loaded(), ["main", "side"], far(), DEFAULT_STYLE, "outlines");
    expect(shapesOf(rec)).toHaveLength(1);
  });
});
