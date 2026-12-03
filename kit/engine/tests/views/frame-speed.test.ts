// What a View does once instead of every frame: the flat ground areas out
// of sight are not drawn, the picture references of a map are kept, a
// tilted view sorts its props once, and a street name is compared only with
// what lies near it. Each must change nothing that is drawn.

import { describe, expect, it } from "vitest";

import type { EngineMap } from "../../src/types.js";
import { collectPictureReferences } from "../../src/views/image-lookup.js";
import { drawGroundAreas } from "../../src/views/layers-areas.js";
import { RecordingCanvas } from "../../src/views/recording-canvas.js";
import { placeRoadLabels, type NamedStreet } from "../../src/views/road-labels.js";
import { TiltedView } from "../../src/views/tilted-view.js";
import { isViewError } from "../../src/views/view-errors.js";
import { smallTown } from "./helpers/small-town.js";

describe("drawGroundAreas with a region", () => {
  const square = (x: number, y: number, color: string) => ({
    id: `g${x}-${y}`,
    color,
    polygon: [{ x, y }, { x: x + 10, y }, { x: x + 10, y: y + 10 }, { x, y: y + 10 }],
  });
  const areas = [square(0, 0, "#111111"), square(500, 0, "#222222"), square(95, 95, "#333333"), square(0, 500, "#444444")];
  const colours = (canvas: RecordingCanvas): unknown[] => canvas.findCalls("fill").map((c) => c.state.fillColor);

  it("draws every area without a region, and only those that reach into the region with one, in list order", () => {
    const all = new RecordingCanvas();
    drawGroundAreas(all, areas);
    expect(colours(all)).toEqual(["#111111", "#222222", "#333333", "#444444"]);
    const some = new RecordingCanvas();
    drawGroundAreas(some, areas, { minX: -5, minY: -5, maxX: 100, maxY: 100 });
    // The third only touches the region's corner; it is kept.
    expect(colours(some)).toEqual(["#111111", "#333333"]);
  });

  it("still leaves out an outline with a point that is not finite, asked once or twice", () => {
    const bad = { id: "bad", color: "#555555", polygon: [{ x: 0, y: 0 }, { x: Number.NaN, y: 0 }, { x: 5, y: 5 }] };
    for (let round = 0; round < 2; round++) {
      const canvas = new RecordingCanvas();
      drawGroundAreas(canvas, [bad, areas[0]!]);
      expect(colours(canvas)).toEqual(["#111111"]);
    }
  });
});

describe("collectPictureReferences", () => {
  it("gives the same answer when asked again, and a new one when the props or the background change", () => {
    const map = { props: [{ kind: "picture:oak" }, { kind: "building" }, { kind: "upload:sign" }, { kind: "picture:oak" }] } as {
      props: { kind: string }[];
      backgroundPicture?: { ref: string };
    };
    expect(collectPictureReferences(map)).toEqual(["oak", "sign"]);
    expect(collectPictureReferences(map)).toBe(collectPictureReferences(map));
    map.props.push({ kind: "picture:elm" });
    expect(collectPictureReferences(map)).toEqual(["oak", "sign", "elm"]);
    map.props = [{ kind: "picture:ash" }];
    expect(collectPictureReferences(map)).toEqual(["ash"]);
    map.backgroundPicture = { ref: "plan" };
    expect(collectPictureReferences(map)).toEqual(["plan", "ash"]);
  });
});

describe("a tilted view's props", () => {
  function town(): EngineMap {
    const map = smallTown();
    map.props.push(
      { id: "b1", kind: "building", x: 20, y: 60, width: 14, height: 10, rotationDegrees: 0 },
      { id: "t1", kind: "tree", x: 40, y: 40, width: 6, height: 6, rotationDegrees: 0 },
    );
    return map;
  }
  const state = { position: { x: 10, y: 0, headingDegrees: 0 } };
  const calls = (view: TiltedView, t: number): string => {
    const canvas = new RecordingCanvas();
    const drawn = view.draw(canvas, state, t);
    if (isViewError(drawn)) throw new Error(drawn.message);
    return JSON.stringify(canvas.getCalls().map((c) => [c.op, ...c.args.map((a) => (typeof a === "object" ? "o" : a))]));
  };

  it("draws a second frame as the first, and follows a new height factor and a new map", () => {
    const made = TiltedView.create(town(), { width: 300, height: 300 });
    if (isViewError(made)) throw new Error(made.message);
    const first = calls(made, 0);
    made.setHeightFactor("building", 1);
    expect(calls(made, 100)).toBe(first);
    made.setHeightFactor("building", 3);
    const taller = calls(made, 200);
    expect(taller).not.toBe(first);
    // The same view after a new map without the building: fewer fills.
    const bare = smallTown();
    made.setMap(bare);
    const fresh = TiltedView.create(bare, { width: 300, height: 300 });
    if (isViewError(fresh)) throw new Error(fresh.message);
    fresh.setHeightFactor("building", 3);
    expect(calls(made, 300)).toBe(calls(fresh, 0));
  });
});

describe("street names and what was placed before", () => {
  const street = (name: string, y: number): NamedStreet => ({ name, width: 8, points: [{ x: 50, y }, { x: 750, y }] });
  const flat = (p: { x: number; y: number }) => p;
  const wide = (name: string): number => name.length * 6;
  const VIEW = { width: 800, height: 600 };

  it("keeps a name off a name placed before it when they would touch, and lets one far away stand", () => {
    // Two streets 6 apart: the second name cannot stand where the first does.
    const near = placeRoadLabels([street("Mill Road", 300), street("Weir Lane", 306)], flat, VIEW, wide);
    const first = near.find((l) => l.name === "Mill Road")!;
    for (const other of near.filter((l) => l.name === "Weir Lane")) {
      expect(Math.abs(other.x - first.x)).toBeGreaterThan((other.width + first.width) / 2 - 12);
    }
    // 200 apart: both stand in the middle.
    const far = placeRoadLabels([street("Mill Road", 100), street("Weir Lane", 300)], flat, VIEW, wide);
    expect(far.filter((l) => l.x === 400).map((l) => l.name)).toEqual(["Mill Road", "Weir Lane"]);
  });

  it("places the same names with many markers given as with none near the streets", () => {
    const streets = [street("Mill Road", 100), street("Weir Lane", 300), street("Tanner Row", 500)];
    const plain = placeRoadLabels(streets, flat, VIEW, wide);
    // Markers far from every name change nothing.
    const discs = Array.from({ length: 40 }, (_, i) => ({ x: 20 + i * 19, y: 200, r: 6 }));
    expect(placeRoadLabels(streets, flat, VIEW, wide, 11, 60, { discs })).toEqual(plain);
  });
});
