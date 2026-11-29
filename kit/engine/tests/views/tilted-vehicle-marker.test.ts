// The "vehicle" player marker in the tilted view: a small raised body with side
// faces, a top face and a front wedge turned to the heading; "arrow" is drawn as
// before (task 3.3, Requirement 11.4).

import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import type { Position } from "../../src/types.js";
import { createCamera, type Camera, type Point } from "../../src/views/camera.js";
import { PLAYER_MARKER_DEFAULT_PX } from "../../src/views/layers-route.js";
import { vehicleGeometry, type PlayerMarker } from "../../src/views/player-marker.js";
import { RecordingCanvas } from "../../src/views/recording-canvas.js";
import { DEFAULT_STYLE } from "../../src/views/style.js";
import { drawTiltedPlayerMarker, type TiltedGroundView } from "../../src/views/tilted-ground.js";
import { projectTilted } from "../../src/views/tilted-projection.js";
import { isViewError } from "../../src/views/view-errors.js";

const camera: Camera = (() => {
  const made = createCamera({ zoom: 2, viewportWidth: 400, viewportHeight: 300 });
  if (isViewError(made)) throw new Error(made.message);
  return made;
})();
const view: TiltedGroundView = { camera, tiltAngleDegrees: 35 };

function draw(position: Position, marker?: PlayerMarker): RecordingCanvas {
  const canvas = new RecordingCanvas();
  expect(drawTiltedPlayerMarker(canvas, position, DEFAULT_STYLE, view, undefined, marker)).toEqual([]);
  return canvas;
}

function sideFaceCount(canvas: RecordingCanvas): number {
  const calls = canvas.getCalls();
  let count = 0;
  for (let i = 0; i < calls.length; i++) {
    const call = calls[i]!;
    if (call.op === "setFillColor" && call.args[0] === DEFAULT_STYLE.raisedBlockSideColor) {
      for (let j = i + 1; j < calls.length && calls[j]!.op !== "setFillColor"; j++) {
        if (calls[j]!.op === "fill") count++;
      }
    }
  }
  return count;
}

function project(p: Point, height: number): Point {
  const s = projectTilted(p, height, 35, camera);
  if (isViewError(s)) throw new Error(s.message);
  return s;
}

const position: Position = { x: 0, y: 0, headingDegrees: 270 };

describe("tilted vehicle marker", () => {
  it("draws the same calls for the default and for \"arrow\", with no side faces", () => {
    const plain = new RecordingCanvas();
    drawTiltedPlayerMarker(plain, position, DEFAULT_STYLE, view);
    expect(draw(position, "arrow").getCalls()).toEqual(plain.getCalls());
    expect(sideFaceCount(plain)).toBe(0);
  });

  it("draws side faces for \"vehicle\" and none for \"arrow\"", () => {
    const vehicle = draw(position, "vehicle");
    expect(sideFaceCount(vehicle)).toBeGreaterThan(0);
    expect(vehicle.findCalls("setFillColor").some((c) => c.args[0] === DEFAULT_STYLE.playerMarkerColor)).toBe(true);
    expect(sideFaceCount(draw(position, "arrow"))).toBe(0);
  });

  it("Property: the front wedge tip is the projected front point, ahead of the body centre along the heading", () => {
    // **Validates: Requirements 11.4**
    fc.assert(
      fc.property(
        fc.double({ min: -50, max: 50, noNaN: true }),
        fc.double({ min: -50, max: 50, noNaN: true }),
        fc.double({ min: 0, max: 359, noNaN: true }),
        (x, y, heading) => {
          const canvas = draw({ x, y, headingDegrees: heading }, "vehicle");
          const size = PLAYER_MARKER_DEFAULT_PX / camera.zoom;
          const lift = size * 0.35;
          const g = vehicleGeometry(x, y, heading, size);
          const moves = canvas.findCalls("moveTo");
          const tip = moves[moves.length - 1]!.args as [number, number];
          const expected = project(g.front, lift);
          expect(tip[0]).toBeCloseTo(expected.x, 6);
          expect(tip[1]).toBeCloseTo(expected.y, 6);
          // The projected heading direction from the centre agrees with the tip's offset.
          const centre = project({ x, y }, lift);
          const ahead = project({ x: x + g.forward.x, y: y + g.forward.y }, lift);
          const dot = (tip[0] - centre.x) * (ahead.x - centre.x) + (tip[1] - centre.y) * (ahead.y - centre.y);
          expect(dot).toBeGreaterThan(0);
        },
      ),
      { numRuns: 100 },
    );
  });
});
