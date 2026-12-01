import fc from "fast-check";
import { describe, expect, it } from "vitest";
import type { PropData } from "../../src/types.js";
import { DEFAULT_BLOCK_DETAIL, drawRaisedBlocks, type RaisedBlock } from "../../src/views/block-drawing.js";
import { createCamera, worldToScreen, type Camera, type Point } from "../../src/views/camera.js";
import { RecordingCanvas } from "../../src/views/recording-canvas.js";
import { DEFAULT_STYLE } from "../../src/views/style.js";
import { focalDistanceFor, projectTilted, unprojectTilted } from "../../src/views/tilted-projection.js";
import { isViewError } from "../../src/views/view-errors.js";

// Property 8: Face order holds for touching and separate blocks alike.
// Validates: Requirements 3.1, 3.2, 3.3, 3.4, 3.5
//
// The reference does not use the drawing code's own sort. It reads the faces
// from the recorded canvas calls, names each one from the block geometry, and
// for every pair of faces that overlap on the screen compares their depth
// along the view ray at the overlap: a point on the ray at depth z has the
// ground forward offset g = (z - f) / cos(tilt). The nearer face (smaller z)
// must have been drawn later.

const WIDTH = 400;
const HEIGHT = 300;
const NUM_RUNS = 200;

interface Rect {
  west: number;
  north: number;
  east: number;
  south: number;
  height: number;
}

interface Scene {
  rects: Rect[];
  centerX: number;
  centerY: number;
  zoom: number;
  rotationDegrees: number;
  tilt: number;
}

interface PlacementSpec {
  mode: "touch" | "apart";
  ref: number;
  side: number;
  along: number;
  halfW: number;
  halfD: number;
  gap: number;
  height: number;
}

const placementArb = fc.record({
  mode: fc.constantFrom<"touch" | "apart">("touch", "apart"),
  ref: fc.nat(8),
  side: fc.integer({ min: 0, max: 3 }),
  along: fc.double({ min: -1, max: 1, noNaN: true }),
  halfW: fc.double({ min: 2, max: 8, noNaN: true }),
  halfD: fc.double({ min: 2, max: 8, noNaN: true }),
  gap: fc.double({ min: 0.5, max: 8, noNaN: true }),
  height: fc.double({ min: 1, max: 30, noNaN: true }),
});

function overlapsInArea(a: Rect, b: Rect): boolean {
  const eps = 1e-6;
  return a.west < b.east - eps && b.west < a.east - eps && a.north < b.south - eps && b.north < a.south - eps;
}

/** Builds the rectangles; undefined when a placement would overlap another block. */
function buildRects(
  first: { x: number; y: number; halfW: number; halfD: number; height: number },
  rest: PlacementSpec[],
  forcedMode: "touch" | "apart" | undefined,
): Rect[] | undefined {
  const rects: Rect[] = [
    {
      west: first.x - first.halfW,
      east: first.x + first.halfW,
      north: first.y - first.halfD,
      south: first.y + first.halfD,
      height: first.height,
    },
  ];
  for (const spec of rest) {
    const ref = rects[spec.ref % rects.length]!;
    const mode = forcedMode ?? spec.mode;
    const gap = mode === "apart" ? spec.gap : 0;
    const refX = (ref.west + ref.east) / 2;
    const refY = (ref.north + ref.south) / 2;
    const refHalfW = (ref.east - ref.west) / 2;
    const refHalfD = (ref.south - ref.north) / 2;
    let x: number;
    let y: number;
    if (spec.side === 0 || spec.side === 1) {
      // west (0) or east (1) of the reference
      x = refX + (spec.side === 0 ? -1 : 1) * (refHalfW + spec.halfW + gap);
      y = refY + spec.along * (refHalfD + spec.halfD);
    } else {
      y = refY + (spec.side === 2 ? -1 : 1) * (refHalfD + spec.halfD + gap);
      x = refX + spec.along * (refHalfW + spec.halfW);
    }
    const next: Rect = {
      west: x - spec.halfW,
      east: x + spec.halfW,
      north: y - spec.halfD,
      south: y + spec.halfD,
      height: spec.height,
    };
    if (rects.some((r) => overlapsInArea(r, next))) return undefined;
    rects.push(next);
  }
  return rects;
}

const sceneArb: fc.Arbitrary<Scene> = fc
  .record({
    first: fc.record({
      x: fc.double({ min: -6, max: 6, noNaN: true }),
      y: fc.double({ min: -6, max: 6, noNaN: true }),
      halfW: fc.double({ min: 2, max: 8, noNaN: true }),
      halfD: fc.double({ min: 2, max: 8, noNaN: true }),
      height: fc.double({ min: 1, max: 30, noNaN: true }),
    }),
    rest: fc.array(placementArb, { minLength: 1, maxLength: 3 }),
    forced: fc.constantFrom<"touch" | "apart" | undefined>("touch", "apart", undefined, undefined),
    centerX: fc.double({ min: -6, max: 6, noNaN: true }),
    centerY: fc.double({ min: -6, max: 6, noNaN: true }),
    zoom: fc.double({ min: 1, max: 2, noNaN: true }),
    rotationDegrees: fc.oneof(fc.constant(0), fc.double({ min: 0, max: 359, noNaN: true })),
    tilt: fc.double({ min: 20, max: 70, noNaN: true }),
  })
  .map((r) => {
    const rects = buildRects(r.first, r.rest, r.forced);
    return rects
      ? { rects, centerX: r.centerX, centerY: r.centerY, zoom: r.zoom, rotationDegrees: r.rotationDegrees, tilt: r.tilt }
      : undefined;
  })
  .filter((s): s is Scene => s !== undefined);

function toBlock(rect: Rect, index: number): RaisedBlock {
  const x = (rect.west + rect.east) / 2;
  const y = (rect.north + rect.south) / 2;
  const prop: PropData = {
    id: `b${index}`,
    kind: "building",
    x,
    y,
    width: rect.east - rect.west,
    height: rect.south - rect.north,
    rotationDegrees: 0,
  };
  return { id: prop.id, ground: { x, y }, prop, height: rect.height };
}

/** A face as the reference sees it: its world shape and the polygon the drawing recorded. */
interface Face {
  block: number;
  kind: "top" | "side";
  /** For a side face, the ground ends of the wall; for a top, unused. */
  a: Point;
  b: Point;
  height: number;
  polygon: Point[];
}

function groundCorners(rect: Rect): Point[] {
  return [
    { x: rect.west, y: rect.north },
    { x: rect.east, y: rect.north },
    { x: rect.east, y: rect.south },
    { x: rect.west, y: rect.south },
  ];
}

function project(p: Point, height: number, tilt: number, camera: Camera): Point {
  const result = projectTilted(p, height, tilt, camera);
  if (isViewError(result)) throw new Error(result.message);
  return result;
}

/** Every face the drawing could produce, with its own projected polygon. */
function candidateFaces(rects: Rect[], tilt: number, camera: Camera): Face[] {
  const faces: Face[] = [];
  rects.forEach((rect, block) => {
    const corners = groundCorners(rect);
    faces.push({
      block,
      kind: "top",
      a: corners[0]!,
      b: corners[0]!,
      height: rect.height,
      polygon: corners.map((c) => project(c, rect.height, tilt, camera)),
    });
    for (let i = 0; i < 4; i++) {
      const a = corners[i]!;
      const b = corners[(i + 1) % 4]!;
      faces.push({
        block,
        kind: "side",
        a,
        b,
        height: rect.height,
        polygon: [project(a, 0, tilt, camera), project(b, 0, tilt, camera), project(b, rect.height, tilt, camera), project(a, rect.height, tilt, camera)],
      });
    }
  });
  return faces;
}

function sameVertices(p: Point[], q: Point[]): boolean {
  if (p.length !== q.length) return false;
  return p.every((a) => q.some((b) => Math.hypot(a.x - b.x, a.y - b.y) < 1e-6));
}

/** The faces filled, in drawing order, read from the recorded calls. */
function recordedPolygons(canvas: RecordingCanvas): Point[][] {
  const polygons: Point[][] = [];
  let points: Point[] = [];
  for (const call of canvas.getCalls()) {
    if (call.op === "beginPath") points = [];
    else if (call.op === "moveTo" || call.op === "lineTo") {
      points.push({ x: call.args[0] as number, y: call.args[1] as number });
    } else if (call.op === "fill") {
      const fill = call.state.fillColor;
      if (fill === DEFAULT_STYLE.raisedBlockTopColor || fill === DEFAULT_STYLE.raisedBlockSideColor) {
        polygons.push(points.slice());
      }
    }
  }
  return polygons;
}

/**
 * True when `p` lies inside the convex polygon by more than `INSIDE_MARGIN_PX`
 * from every edge. A point on an edge, or in a face thinner than the margin,
 * is not an overlap of two faces on the screen.
 */
const INSIDE_MARGIN_PX = 0.01;

function isInside(poly: Point[], p: Point): boolean {
  let positive = 0;
  let negative = 0;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i]!;
    const b = poly[(i + 1) % poly.length]!;
    const length = Math.hypot(b.x - a.x, b.y - a.y);
    if (length === 0) continue;
    const distance = ((b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x)) / length;
    if (distance > INSIDE_MARGIN_PX) positive++;
    else if (distance < -INSIDE_MARGIN_PX) negative++;
    else return false;
  }
  return positive === 0 || negative === 0;
}

/** Interior sample points of a convex quadrilateral. */
function samples(poly: Point[]): Point[] {
  const result: Point[] = [];
  const steps = [0.1, 0.3, 0.5, 0.7, 0.9];
  for (const u of steps) {
    for (const v of steps) {
      const top = { x: poly[0]!.x + (poly[1]!.x - poly[0]!.x) * u, y: poly[0]!.y + (poly[1]!.y - poly[0]!.y) * u };
      const bottom = { x: poly[3]!.x + (poly[2]!.x - poly[3]!.x) * u, y: poly[3]!.y + (poly[2]!.y - poly[3]!.y) * u };
      result.push({ x: top.x + (bottom.x - top.x) * v, y: top.y + (bottom.y - top.y) * v });
    }
  }
  return result;
}

/** Depth along the view ray of the point of a face that shows at a screen point. */
function depthAt(face: Face, screen: Point, tilt: number, camera: Camera, focal: number): number {
  const cos = Math.cos((tilt * Math.PI) / 180);
  const forwardOf = (ground: Point): number => {
    const flat = worldToScreen(camera, ground);
    if (isViewError(flat)) throw new Error(flat.message);
    return camera.viewportHeight / 2 - flat.y;
  };
  if (face.kind === "top") {
    const ground = unprojectTilted(screen, tilt, camera, undefined, face.height);
    if (isViewError(ground)) throw new Error(ground.message);
    return focal + forwardOf(ground) * cos;
  }
  // A wall point at share s has lateral offset X(s) and forward offset g(s);
  // the screen column fixes X / z = u, which is linear in s.
  const halfW = camera.viewportWidth / 2;
  const lateralOf = (ground: Point): number => {
    const flat = worldToScreen(camera, ground);
    if (isViewError(flat)) throw new Error(flat.message);
    return flat.x - halfW;
  };
  const u = (screen.x - halfW) / focal;
  const xa = lateralOf(face.a);
  const xb = lateralOf(face.b);
  const ga = forwardOf(face.a);
  const gb = forwardOf(face.b);
  const s = (u * (focal + cos * ga) - xa) / (xb - xa - u * cos * (gb - ga));
  return focal + (ga + s * (gb - ga)) * cos;
}

describe("face order, pairwise reference on recorded calls", () => {
  it("draws the nearer of two overlapping faces later, for touching and separate blocks", () => {
    fc.assert(
      fc.property(sceneArb, (scene) => {
        const camera = createCamera({
          centerX: scene.centerX,
          centerY: scene.centerY,
          zoom: scene.zoom,
          rotationDegrees: scene.rotationDegrees,
          viewportWidth: WIDTH,
          viewportHeight: HEIGHT,
        });
        if (isViewError(camera)) throw new Error(camera.message);
        const focal = focalDistanceFor(scene.tilt, HEIGHT);
        if (isViewError(focal)) throw new Error(focal.message);
        const blocks = scene.rects.map(toBlock);
        const canvas = new RecordingCanvas();
        const notices = drawRaisedBlocks(
          canvas,
          blocks,
          { camera, tiltAngleDegrees: scene.tilt },
          DEFAULT_STYLE,
          DEFAULT_BLOCK_DETAIL,
        );
        // Blocks under the near clip are skipped on purpose; only fully drawn sets are judged.
        fc.pre(notices.length === 0);
        const candidates = candidateFaces(scene.rects, scene.tilt, camera);
        const drawn: Face[] = recordedPolygons(canvas).map((polygon) => {
          const match = candidates.find((c) => sameVertices(c.polygon, polygon));
          if (!match) throw new Error("A drawn face matches no face of any block.");
          return { ...match, polygon };
        });
        const epsilon = 1e-6;
        for (let p = 0; p < drawn.length; p++) {
          for (let q = p + 1; q < drawn.length; q++) {
            const earlier = drawn[p]!;
            const later = drawn[q]!;
            for (const [from, into] of [
              [earlier, later],
              [later, earlier],
            ] as const) {
              for (const point of samples(from.polygon)) {
                if (!isInside(from.polygon, point) || !isInside(into.polygon, point)) continue;
                const zEarlier = depthAt(earlier, point, scene.tilt, camera, focal);
                const zLater = depthAt(later, point, scene.tilt, camera, focal);
                // Smaller z is nearer the eye; the nearer face must come later.
                expect(zEarlier).toBeGreaterThanOrEqual(zLater - epsilon * Math.max(1, Math.abs(zLater)));
              }
            }
          }
        }
      }),
      { numRuns: NUM_RUNS },
    );
  });
});
