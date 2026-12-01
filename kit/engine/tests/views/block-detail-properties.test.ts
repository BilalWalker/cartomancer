import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { drawRaisedBlocks, FLOOR_HEIGHT, type ResolvedBlockDetail } from "../../src/views/block-drawing.js";
import type { Point } from "../../src/views/camera.js";
import { RecordingCanvas } from "../../src/views/recording-canvas.js";
import { DEFAULT_STYLE, resolveStyle } from "../../src/views/style.js";
import { footprintUnderNearClip, propFootprintCorners } from "../../src/views/tilted-ground.js";
import { projectTilted, unprojectTilted } from "../../src/views/tilted-projection.js";
import { isViewError } from "../../src/views/view-errors.js";
import {
  groundView,
  insideConvex,
  narrowestExtent,
  paintedPaths,
  raisedBlock,
  type BlockSpec,
} from "./helpers/block-detail-calls.js";

const NUM_RUNS = 150;
const OFF: ResolvedBlockDetail = { windows: false, roofRim: false, shadow: false };

const specArb: fc.Arbitrary<BlockSpec> = fc.record({
  x: fc.double({ min: -30, max: 30, noNaN: true }),
  y: fc.double({ min: -30, max: 30, noNaN: true }),
  width: fc.double({ min: 2, max: 30, noNaN: true }),
  depth: fc.double({ min: 2, max: 30, noNaN: true }),
  rotationDegrees: fc.double({ min: 0, max: 360, noNaN: true }),
  height: fc.double({ min: 0, max: 40, noNaN: true }),
});
const tiltArb = fc.double({ min: 20, max: 70, noNaN: true });
const turnArb = fc.double({ min: 0, max: 360, noNaN: true });
const zoomArb = fc.double({ min: 0.5, max: 6, noNaN: true });

// Feature: city-buildings, Property 9: Window row count follows the floor-height rule and stays inside its face
// **Validates: Requirements 4.2, 4.3, 4.4, 4.6, 4.7**
describe("Property 9: window rows", () => {
  it("draws floor(height / 4) rows on each face of 6 pixels or more, each mark inside its face", () => {
    let rowsSeen = 0;
    fc.assert(
      fc.property(specArb, tiltArb, turnArb, zoomArb, (spec, tilt, turn, zoom) => {
        const canvas = new RecordingCanvas();
        const block = raisedBlock("b", spec);
        const notices = drawRaisedBlocks(canvas, [block], groundView(tilt, turn, zoom), DEFAULT_STYLE, {
          ...OFF,
          windows: true,
        });
        if (notices.length > 0) return; // the block could not be placed
        let face: Point[] | undefined;
        const rowsByFace = new Map<Point[], number>();
        for (const painted of paintedPaths(canvas)) {
          if (painted.op !== "fill") continue;
          if (painted.color === DEFAULT_STYLE.raisedBlockSideColor) {
            face = painted.subpaths[0]!;
            rowsByFace.set(face, 0);
          } else if (painted.color === DEFAULT_STYLE.raisedBlockWindowColor) {
            expect(face).toBeDefined();
            rowsByFace.set(face!, rowsByFace.get(face!)! + 1);
            for (const mark of painted.subpaths) {
              for (const p of mark) expect(insideConvex(face!, p, 1e-6)).toBe(true);
            }
          }
        }
        for (const [quad, rows] of rowsByFace) {
          const wide = Math.hypot(quad[1]!.x - quad[0]!.x, quad[1]!.y - quad[0]!.y) >= 6;
          expect(rows).toBe(wide ? Math.floor(spec.height / FLOOR_HEIGHT) : 0);
          rowsSeen += rows;
        }
      }),
      { numRuns: NUM_RUNS },
    );
    expect(rowsSeen).toBeGreaterThan(0);
  });
});

// Feature: city-buildings, Property 10: Roof rim is inset correctly and stays inside the top face
// **Validates: Requirements 5.2, 5.5, 5.6**
describe("Property 10: roof rim", () => {
  it("is inset by min(1, shorter side / 4), inside the roof, and absent on a roof under 6 pixels", () => {
    let rimsSeen = 0;
    fc.assert(
      fc.property(specArb, tiltArb, turnArb, zoomArb, (spec, tilt, turn, zoom) => {
        const view = groundView(tilt, turn, zoom);
        const canvas = new RecordingCanvas();
        const notices = drawRaisedBlocks(canvas, [raisedBlock("b", spec)], view, DEFAULT_STYLE, {
          ...OFF,
          roofRim: true,
        });
        if (notices.length > 0) return;
        const painted = paintedPaths(canvas);
        const roof = painted.find((p) => p.op === "fill" && p.color === DEFAULT_STYLE.raisedBlockTopColor)!.subpaths[0]!;
        const rims = painted.filter((p) => p.op === "stroke" && p.color === DEFAULT_STYLE.raisedBlockRoofRimColor);
        if (narrowestExtent(roof) < 6) {
          expect(rims).toHaveLength(0);
          return;
        }
        expect(rims).toHaveLength(1);
        rimsSeen++;
        const rim = rims[0]!.subpaths[0]!;
        expect(rim).toHaveLength(4);
        const inset = Math.min(1, Math.min(spec.width, spec.depth) / 4);
        const turned = (spec.rotationDegrees * Math.PI) / 180;
        for (const p of rim) {
          expect(insideConvex(roof, p, 1e-6)).toBe(true);
          const world = unprojectTilted(p, tilt, view.camera, undefined, spec.height);
          if (isViewError(world)) throw new Error(world.message);
          const dx = world.x - spec.x;
          const dy = world.y - spec.y;
          const lx = dx * Math.cos(turned) + dy * Math.sin(turned);
          const ly = -dx * Math.sin(turned) + dy * Math.cos(turned);
          expect(Math.abs(Math.abs(lx) - (spec.width / 2 - inset))).toBeLessThan(1e-5);
          expect(Math.abs(Math.abs(ly) - (spec.depth / 2 - inset))).toBeLessThan(1e-5);
        }
      }),
      { numRuns: NUM_RUNS },
    );
    expect(rimsSeen).toBeGreaterThan(0);
  });
});

// Feature: city-buildings, Property 11: Shadows are cast in a fixed world direction, sized by height, and drawn before any block
// **Validates: Requirements 6.2, 6.3, 6.6, 6.7**
describe("Property 11: ground shadows", () => {
  it("covers the footprint swept towards (+1, +1) by half the height, before every block, none at height 0", () => {
    const heightArb = fc.oneof(fc.constant(0), fc.double({ min: 0.5, max: 40, noNaN: true }));
    const smallSpecArb = fc.record({
      x: fc.double({ min: -30, max: 30, noNaN: true }),
      y: fc.double({ min: -30, max: 30, noNaN: true }),
      width: fc.double({ min: 2, max: 10, noNaN: true }),
      depth: fc.double({ min: 2, max: 10, noNaN: true }),
      rotationDegrees: fc.double({ min: 0, max: 360, noNaN: true }),
      height: heightArb,
    });
    fc.assert(
      fc.property(fc.array(smallSpecArb, { minLength: 1, maxLength: 4 }), tiltArb, turnArb, zoomArb, (specs, tilt, turn, zoom) => {
        const view = groundView(tilt, turn, zoom);
        const blocks = specs.map((spec, i) => raisedBlock(`b${i}`, spec));
        const expected: Point[][] = [];
        for (const block of blocks) {
          const corners = propFootprintCorners(block.prop);
          fc.pre(!footprintUnderNearClip(block.prop, view));
          for (const c of corners) fc.pre(!isViewError(projectTilted(c, block.height, tilt, view.camera)));
          if (block.height === 0) continue;
          const length = 0.5 * block.height;
          const shift = { x: length / Math.SQRT2, y: length / Math.SQRT2 };
          const ground = [...corners, ...corners.map((c) => ({ x: c.x + shift.x, y: c.y + shift.y }))];
          const projected: Point[] = [];
          for (const g of ground) {
            const s = projectTilted(g, 0, tilt, view.camera);
            fc.pre(!isViewError(s));
            projected.push(s as Point);
          }
          expected.push(projected);
        }
        const canvas = new RecordingCanvas();
        drawRaisedBlocks(canvas, blocks, view, DEFAULT_STYLE, { ...OFF, shadow: true });
        const painted = paintedPaths(canvas);
        const shadows = painted.filter((p) => p.op === "fill" && p.color === DEFAULT_STYLE.raisedBlockShadowColor);
        expect(shadows).toHaveLength(expected.length);
        for (const points of expected) {
          const match = shadows.find((shadow) => {
            const polygon = shadow.subpaths[0]!;
            return (
              polygon.every((v) => points.some((p) => Math.hypot(p.x - v.x, p.y - v.y) < 1e-6)) &&
              points.every((p) => insideConvex(polygon, p, 1e-6))
            );
          });
          expect(match, "a shadow that covers the swept footprint").toBeDefined();
        }
        const blockFills = painted.filter(
          (p) =>
            p.op === "fill" &&
            (p.color === DEFAULT_STYLE.raisedBlockTopColor || p.color === DEFAULT_STYLE.raisedBlockSideColor),
        );
        for (const shadow of shadows) {
          for (const fill of blockFills) expect(shadow.index).toBeLessThan(fill.index);
        }
      }),
      { numRuns: NUM_RUNS },
    );
  });
});

// Feature: city-buildings, Property 22: The style colour rule covers the three new keys
// **Validates: Requirements 7.3, 7.4, 7.5**
describe("Property 22: style colour rule for the new keys", () => {
  const keys = [
    ["raisedBlockWindow", "raisedBlockWindowColor"],
    ["raisedBlockRoofRim", "raisedBlockRoofRimColor"],
    ["raisedBlockShadow", "raisedBlockShadowColor"],
  ] as const;

  /** Independent model of the rule: no code shared with style.ts. */
  function modelAccepts(value: unknown): boolean {
    return typeof value === "string" && /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/.test(value);
  }

  const hex = fc.constantFrom(..."0123456789abcdefABCDEF".split(""));
  const candidate = fc.oneof(
    fc.tuple(fc.constantFrom(3, 6, 8), fc.array(hex, { minLength: 8, maxLength: 8 })).map(([n, d]) => "#" + d.slice(0, n).join("")),
    fc.tuple(fc.integer({ min: 0, max: 10 }), fc.array(hex, { minLength: 10, maxLength: 10 })).map(([n, d]) => "#" + d.slice(0, n).join("")),
    fc.string({ maxLength: 10 }),
    fc.oneof(fc.integer(), fc.constant(undefined), fc.constant(null)),
  );

  it("takes a usable colour as given, and otherwise the default with one notice naming the key", () => {
    fc.assert(
      fc.property(fc.constantFrom(...keys), candidate, ([key, field], value) => {
        const { resolved, notices } = resolveStyle({ colors: { [key]: value as string }, lineStyles: {} });
        const fields = resolved as unknown as Record<string, unknown>;
        const defaults = DEFAULT_STYLE as unknown as Record<string, unknown>;
        if (modelAccepts(value)) {
          expect(fields[field]).toBe(value);
          expect(notices).toEqual([]);
        } else {
          expect(fields[field]).toBe(defaults[field]);
          expect(notices).toHaveLength(1);
          expect(notices[0]!.message).toContain(`"${key}"`);
          expect(notices[0]!.message).toContain(String(defaults[field]));
        }
      }),
      { numRuns: NUM_RUNS },
    );
  });
});
