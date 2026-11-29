// The "vehicle" player marker in the flat views: a rounded body with a front
// turned to the heading, and "arrow" drawn as before (task 3.2, Requirement 11.4).

import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import type { Position } from "../../src/types.js";
import { createCamera, type Camera } from "../../src/views/camera.js";
import { FullMap } from "../../src/views/full-map.js";
import { drawPlayerMarker } from "../../src/views/layers-route.js";
import { Minimap } from "../../src/views/minimap.js";
import { vehicleGeometry, type PlayerMarker } from "../../src/views/player-marker.js";
import { RecordingCanvas } from "../../src/views/recording-canvas.js";
import { DEFAULT_STYLE } from "../../src/views/style.js";
import { isViewError } from "../../src/views/view-errors.js";
import { expandLayers } from "./helpers/expand-layers.js";
import { smallTown } from "./helpers/small-town.js";

function camera(): Camera {
  const made = createCamera({ viewportWidth: 400, viewportHeight: 300 });
  if (isViewError(made)) throw new Error(made.message);
  return made;
}

function drawMarker(position: Position, marker?: PlayerMarker): RecordingCanvas {
  const canvas = new RecordingCanvas();
  expect(drawPlayerMarker(canvas, position, camera(), DEFAULT_STYLE, undefined, marker)).toEqual([]);
  return canvas;
}

function arcCount(canvas: RecordingCanvas): number {
  return expandLayers(canvas.getCalls()).filter((c) => c.op === "arc").length;
}

const position: Position = { x: 30, y: 40, headingDegrees: 90 };

describe("vehicle marker geometry", () => {
  it("Property: the front point lies in the heading direction from the centre", () => {
    // **Validates: Requirements 11.4**
    fc.assert(
      fc.property(
        fc.double({ min: -1000, max: 1000, noNaN: true }),
        fc.double({ min: -1000, max: 1000, noNaN: true }),
        fc.double({ min: -720, max: 720, noNaN: true }),
        fc.double({ min: 4, max: 60, noNaN: true }),
        (x, y, heading, size) => {
          const g = vehicleGeometry(x, y, heading, size);
          const rad = (heading * Math.PI) / 180;
          expect(g.front.x - x).toBeCloseTo((size / 2) * Math.cos(rad), 6);
          expect(g.front.y - y).toBeCloseTo((size / 2) * Math.sin(rad), 6);
          expect(g.wedge[0]).toEqual(g.front);
        },
      ),
      { numRuns: 100 },
    );
  });
});

describe("vehicle marker drawing", () => {
  it("draws the same calls for the default and for \"arrow\"", () => {
    const plain = new RecordingCanvas();
    drawPlayerMarker(plain, position, camera(), DEFAULT_STYLE);
    expect(drawMarker(position, "arrow").getCalls()).toEqual(plain.getCalls());
    expect(drawMarker(position).getCalls()).toEqual(plain.getCalls());
    expect(arcCount(plain)).toBe(0);
  });

  it("draws a rounded body for \"vehicle\" in the player marker colour, with the front wedge on the heading", () => {
    const canvas = drawMarker(position, "vehicle");
    expect(arcCount(canvas)).toBe(4);
    expect(canvas.findCalls("setFillColor")[0]!.args[0]).toBe(DEFAULT_STYLE.playerMarkerColor);
    const tip = canvas.findCalls("moveTo")[0]!.args as [number, number];
    expect(tip[0]).toBeCloseTo(30, 9);
    expect(tip[1]).toBeCloseTo(48, 9);
  });

  it("is used by the Minimap and the Full_Map when the option says \"vehicle\"", () => {
    const state = { position };
    const counts = (marker: PlayerMarker): number[] => {
      const mini = Minimap.create(smallTown(), { width: 200, height: 200, playerMarker: marker });
      const full = FullMap.create(smallTown(), { width: 200, height: 200, playerMarker: marker });
      if (isViewError(mini) || isViewError(full)) throw new Error("view not built");
      const a = new RecordingCanvas();
      const b = new RecordingCanvas();
      mini.draw(a, state, 0);
      full.draw(b, state, 0);
      return [arcCount(a), arcCount(b)];
    };
    const arrow = counts("arrow");
    const vehicle = counts("vehicle");
    expect(vehicle[0]! - arrow[0]!).toBe(4);
    expect(vehicle[1]! - arrow[1]!).toBe(4);
  });
});
