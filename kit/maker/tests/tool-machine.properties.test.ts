import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { Engine } from "@kit/index.js";
import { documentToText } from "../src/model/serialize.js";
import { createToolState, step } from "../src/model/tool-machine.js";
import type { ToolEvent } from "../src/model/tool-machine.js";
import type { Document } from "../src/model/types.js";
import { gridSteps, pointerFor, smallDocument } from "./generators.js";

function loadErrors(doc: Document): string[] {
  const result = new Engine().loadMap(documentToText(doc));
  return "errors" in result ? result.errors.map((e) => e.message) : [];
}

const KEYS = [
  "v", "r", "p", "a", "b", "g", "i", " ", "Enter", "Escape", "ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown",
  "Tab", "Delete", "Backspace", "+", "-", "0", "?",
];

/** A short gesture a person would make, so sequences reach roads, drags and deletes. */
function gestureFor(doc: Document): fc.Arbitrary<ToolEvent[]> {
  const point = pointerFor(doc);
  const k = (key: string, shift = false): ToolEvent => ({ type: "key", key, shift });
  const at = (type: "pointerDown" | "pointerMove" | "pointerUp" | "doubleClick", p: { x: number; y: number }): ToolEvent => ({ type, point: p });
  return fc.oneof(
    fc
      .tuple(fc.array(point, { minLength: 2, maxLength: 4 }), fc.boolean())
      .map(([ps, dbl]) => [k("r"), ...ps.map((p) => at("pointerDown", p)), dbl ? at("doubleClick", ps[ps.length - 1]!) : k("Enter")]),
    fc.tuple(point, point).map(([a, b]) => [k("v"), at("pointerDown", a), at("pointerMove", b), at("pointerUp", b)]),
    point.map((p) => [k("v"), at("pointerDown", p), at("pointerUp", p), k("Delete")]),
    fc.tuple(point, fc.constantFrom("ArrowLeft", "ArrowUp", "ArrowDown", "ArrowRight"), fc.boolean()).map(([p, a, s]) => [k("v"), at("pointerDown", p), at("pointerUp", p), k(a, s)]),
    fc.array(eventFor(doc), { maxLength: 6 }),
  );
}

function eventFor(doc: Document): fc.Arbitrary<ToolEvent> {
  const point = pointerFor(doc);
  return fc.oneof(
    { weight: 4, arbitrary: fc.tuple(fc.constantFrom("pointerDown", "pointerMove", "pointerUp", "doubleClick"), point).map(([type, p]) => ({ type, point: p }) as ToolEvent) },
    { weight: 4, arbitrary: fc.tuple(fc.constantFrom(...KEYS), fc.boolean()).map(([k, shift]) => ({ type: "key", key: k, shift }) as ToolEvent) },
    { weight: 1, arbitrary: fc.constantFrom(...(["main", "side", "footpath", "corridor"] as const)).map((roadKind): ToolEvent => ({ type: "choose", choice: { roadKind } })) },
    { weight: 1, arbitrary: fc.constantFrom<number | null>(null, 5, 20, 0, -3, NaN).map((roadWidth): ToolEvent => ({ type: "choose", choice: { roadWidth } })) },
  );
}

describe("Tool machine: any tool event sequence leaves a Document the Engine loads", () => {
  /** **Validates: Requirements 3.2, 5.2, 5.4, 5.5, 5.7** */
  it("loads without errors after every History step and at the end", () => {
    let roadSteps = 0;
    let moveSteps = 0;
    let deleteSteps = 0;
    fc.assert(
      fc.property(
        smallDocument.chain((doc) => fc.tuple(fc.constant(doc), gridSteps, fc.array(gestureFor(doc), { maxLength: 8 }))),
        ([doc, grid, gestures]) => {
          let state = createToolState(doc, { gridStep: grid });
          for (const event of gestures.flat()) {
            const result = step(state, event);
            state = result.state;
            for (const cmd of result.commands) {
              if (cmd.type !== "commit") continue;
              if (cmd.label === "road") roadSteps++;
              else if (cmd.label === "move") moveSteps++;
              else deleteSteps++;
              expect(loadErrors(cmd.doc)).toEqual([]);
            }
          }
          expect(loadErrors(state.doc)).toEqual([]);
        },
      ),
      { numRuns: 100 },
    );
    // The generated sequences must reach all three kinds of step.
    expect(roadSteps).toBeGreaterThan(0);
    expect(moveSteps).toBeGreaterThan(0);
    expect(deleteSteps).toBeGreaterThan(0);
  });
});
