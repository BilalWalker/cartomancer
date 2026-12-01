// A drag passes its pointer start point to the full map pan, so the ground
// point grabbed at the press stays under the pointer, flat and tilted.
// **Validates: Requirements 19.1, 19.2, 19.3, 19.4**

import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { screenToWorld } from "../../src/views/camera.js";
import { FullMap } from "../../src/views/full-map.js";
import {
  createInputState,
  processEvents,
  type InputEvent,
} from "../../src/views/input-state-machine.js";
import { projectTilted, unprojectTilted } from "../../src/views/tilted-projection.js";
import { isViewError } from "../../src/views/view-errors.js";
import { smallTown } from "./helpers/small-town.js";

const TOLERANCE_PX = 0.001;

function make(tilted: boolean, tilt: number, width: number, height: number): FullMap {
  const view = FullMap.create(smallTown(), { tilted, tiltAngleDegrees: tilt, width, height });
  if (isViewError(view)) throw new Error(view.message);
  return view;
}

const ev = (kind: "pointerdown" | "pointermove" | "pointerup", x: number, y: number, t = 0): InputEvent => ({
  kind,
  x,
  y,
  timestampMs: t,
  pointerId: 1,
});

describe("Property 25: A drag keeps the grabbed ground point under the pointer", () => {
  it("holds at every step of a generated drag, flat and tilted", () => {
    const step = fc.record({
      dx: fc.double({ min: -12, max: 12, noNaN: true }),
      dy: fc.double({ min: -12, max: 12, noNaN: true }),
    });
    fc.assert(
      fc.property(
        fc.boolean(),
        fc.double({ min: 20, max: 70, noNaN: true }),
        fc.record({ width: fc.integer({ min: 240, max: 900 }), height: fc.integer({ min: 240, max: 700 }) }),
        fc.double({ min: 0, max: 1, noNaN: true }),
        fc.double({ min: 0, max: 1, noNaN: true }),
        fc.array(step, { minLength: 1, maxLength: 8 }),
        (tilted, tilt, size, u, v, steps) => {
          const view = make(tilted, tilt, size.width, size.height);
          const ground = (p: { x: number; y: number }) =>
            tilted ? unprojectTilted(p, tilt, view.getCamera()) : screenToWorld(view.getCamera(), p);
          const screen = (g: { x: number; y: number }) =>
            tilted ? projectTilted(g, 0, tilt, view.getCamera()) : projectFlat(view, g);
          const press = { x: size.width * (0.1 + 0.8 * u), y: size.height * (0.1 + 0.8 * v) };
          const grabbed = ground(press);
          if (isViewError(grabbed)) throw new Error(grabbed.message);

          let state = createInputState();
          let pointer = press;
          let events: InputEvent[] = [ev("pointerdown", press.x, press.y)];
          const all = steps.map((s, i) => {
            pointer = { x: pointer.x + s.dx, y: pointer.y + s.dy };
            return ev(i === steps.length - 1 ? "pointerup" : "pointermove", pointer.x, pointer.y, i + 1);
          });
          events = events.concat(all);
          let dragged = false;
          for (const e of events) {
            const out = processEvents(state, [e]);
            state = out.state;
            for (const command of out.commands) {
              if (command.type !== "pan") continue;
              const result = view.applyCommand(command);
              expect(isViewError(result)).toBe(false);
              dragged = true;
              const end = { x: (e as { x: number }).x, y: (e as { y: number }).y };
              const s = screen(grabbed);
              if (isViewError(s)) throw new Error(s.message);
              expect(Math.abs(s.x - end.x)).toBeLessThan(TOLERANCE_PX);
              expect(Math.abs(s.y - end.y)).toBeLessThan(TOLERANCE_PX);
            }
          }
          if (!dragged) expect(view.getCamera()).toEqual(make(tilted, tilt, size.width, size.height).getCamera());
        },
      ),
      { numRuns: 100 },
    );
  });
});

function projectFlat(view: FullMap, g: { x: number; y: number }): { x: number; y: number } {
  const camera = view.getCamera();
  return {
    x: (g.x - camera.centerX) * camera.zoom + camera.viewportWidth / 2,
    y: (g.y - camera.centerY) * camera.zoom + camera.viewportHeight / 2,
  };
}

describe("The pan command shape", () => {
  it("carries the press point for the first step and the previous point after", () => {
    const { commands } = processEvents(createInputState(), [
      ev("pointerdown", 5, 6),
      ev("pointermove", 25, 6),
      ev("pointermove", 30, 16),
      ev("pointerup", 31, 16),
    ]);
    expect(commands).toEqual([
      { type: "pan", dx: 20, dy: 0, from: { x: 5, y: 6 } },
      { type: "pan", dx: 5, dy: 10, from: { x: 25, y: 6 } },
      { type: "pan", dx: 1, dy: 0, from: { x: 30, y: 16 } },
    ]);
  });

  it("gives a keyboard pan no start point and pans from the viewport centre", () => {
    const { commands } = processEvents(createInputState(), [{ kind: "keydown", key: "ArrowLeft", timestampMs: 0 }]);
    expect(commands).toEqual([{ type: "panFraction", fx: 0.1, fy: 0 }]);
    const view = make(true, 45, 400, 300);
    const centre = { x: 200, y: 150 };
    const grabbed = unprojectTilted(centre, 45, view.getCamera());
    if (isViewError(grabbed)) throw new Error(grabbed.message);
    expect(isViewError(view.applyCommand(commands[0]!))).toBe(false);
    const s = projectTilted(grabbed, 0, 45, view.getCamera());
    if (isViewError(s)) throw new Error(s.message);
    expect(s.x).toBeCloseTo(240, 3);
    expect(s.y).toBeCloseTo(150, 3);
  });

  it("applyCommand hands from to pan on a tilted map", () => {
    const view = make(true, 45, 400, 300);
    const from = { x: 100, y: 250 };
    const grabbed = unprojectTilted(from, 45, view.getCamera());
    if (isViewError(grabbed)) throw new Error(grabbed.message);
    view.applyCommand({ type: "pan", dx: 10, dy: -8, from });
    const s = projectTilted(grabbed, 0, 45, view.getCamera());
    if (isViewError(s)) throw new Error(s.message);
    expect(s.x).toBeCloseTo(110, 3);
    expect(s.y).toBeCloseTo(242, 3);
  });
});
