// Street names: the map file field, which roads are one street, where the
// names go on the screen, and what a view draws.

import { describe, expect, it } from "vitest";

import { Engine, saveMap, type EngineMap, type MapFile } from "../../src/index.js";
import { createCamera, worldToScreen } from "../../src/views/camera.js";
import { RecordingCanvas } from "../../src/views/recording-canvas.js";
import {
  drawRoadLabels,
  namedStreets,
  placeRoadLabels,
  ROAD_LABEL_REPEAT_PX,
  ROAD_LABEL_SPOT_STEP,
  type NamedStreet,
} from "../../src/views/road-labels.js";
import { DEFAULT_STYLE } from "../../src/views/style.js";
import { FullMap } from "../../src/views/full-map.js";
import { TiltedView } from "../../src/views/tilted-view.js";
import { isViewError } from "../../src/views/view-errors.js";

// Mill Road runs a - b - c - d (three pieces, 300 long); Quay Lane leaves b
// to the south; one road has no name.
function file(extra: Record<string, unknown> = {}): string {
  const road = (id: string, fromNodeId: string, toNodeId: string, name?: unknown, width = 8) => ({
    id,
    fromNodeId,
    toNodeId,
    width,
    kind: "main",
    ...(name === undefined ? {} : { name }),
  });
  return JSON.stringify({
    formatVersion: 1,
    nodes: [
      { id: "a", x: 0, y: 0 },
      { id: "b", x: 100, y: 0 },
      { id: "c", x: 200, y: 0 },
      { id: "d", x: 300, y: 0 },
      { id: "e", x: 100, y: 150 },
      { id: "f", x: 300, y: 150 },
    ],
    roads: [
      road("m2", "b", "c", "Mill Road"),
      road("m1", "a", "b", "Mill Road"),
      road("m3", "d", "c", "Mill Road", 14),
      road("q1", "b", "e", "Quay Lane"),
      road("plain", "e", "f"),
    ],
    places: [],
    blockedAreas: [],
    props: [],
    style: { colors: {}, lineStyles: {} },
    ...extra,
  });
}

function loaded(text = file()): EngineMap {
  const engine = new Engine();
  const result = engine.loadMap(text);
  if ("errors" in result) throw new Error(JSON.stringify(result.errors));
  return engine.getMap()!;
}

const VIEW = { width: 800, height: 600 };
const flat = (p: { x: number; y: number }) => p;
const wide = (name: string): number => name.length * 6;

describe("the name of a road in a map file", () => {
  it("is optional, kept by the loader and written back by saveMap", () => {
    const map = loaded();
    expect(map.roads.map((r) => r.name)).toEqual(["Mill Road", "Mill Road", "Mill Road", "Quay Lane", undefined]);
    const saved = JSON.parse(saveMap(map)) as MapFile;
    expect(saved.roads[0]).toMatchObject({ name: "Mill Road" });
    expect(saved.roads[4]).not.toHaveProperty("name");
  });

  it("must be a text that is not empty", () => {
    for (const bad of ["", 7, null, true]) {
      const text = file().replace('"name":"Quay Lane"', `"name":${JSON.stringify(bad)}`);
      expect(new Engine().loadMap(text), String(bad)).toHaveProperty("errors");
    }
  });
});

describe("the named streets of a map", () => {
  it("joins the roads of one name end to end, whatever their order and direction in the file", () => {
    const streets = namedStreets(loaded());
    expect(streets.map((s) => s.name)).toEqual(["Mill Road", "Quay Lane"]);
    const mill = streets[0]!;
    // From one end to the other, in either direction.
    const xs = mill.points.map((p) => p.x);
    expect([xs, [...xs].reverse()]).toContainEqual([0, 100, 200, 300]);
    // The widest road of the street gives its width, and wide streets come first.
    expect(mill.width).toBe(14);
    expect(streets[1]!.points).toEqual([
      { x: 100, y: 0 },
      { x: 100, y: 150 },
    ]);
  });

  it("gives none for a map with no named road, and the same list each time for one map", () => {
    const plain = loaded(file().replace(/,"name":"[^"]*"/g, ""));
    expect(namedStreets(plain)).toEqual([]);
    const map = loaded();
    expect(namedStreets(map)).toBe(namedStreets(map));
  });

  it("ends a street where three roads of its name meet", () => {
    const fork = loaded(file().replace('"name":"Quay Lane"', '"name":"Mill Road"'));
    const streets = namedStreets(fork);
    expect(streets.every((s) => s.name === "Mill Road")).toBe(true);
    expect(streets.length).toBe(3);
    expect(streets.reduce((sum, s) => sum + s.points.length - 1, 0)).toBe(4);
  });
});

describe("where street names go", () => {
  const street = (name: string, points: Array<[number, number]>, width = 8): NamedStreet => ({
    name,
    width,
    points: points.map(([x, y]) => ({ x, y })),
  });

  it("puts a name in the middle of a street that is long enough, along it and upright", () => {
    const [label, ...rest] = placeRoadLabels([street("Mill Road", [[100, 300], [400, 300]])], flat, VIEW, wide);
    expect(rest).toEqual([]);
    expect(label).toMatchObject({ name: "Mill Road", x: 250, y: 300, angle: 0 });
    // The same street drawn from right to left reads the same way.
    const back = placeRoadLabels([street("Mill Road", [[400, 300], [100, 300]])], flat, VIEW, wide);
    expect(back[0]!.angle).toBeCloseTo(0, 12);
    // A street running up the screen is written bottom to top or top to bottom, never upside down.
    for (const points of [[[300, 100], [300, 500]], [[300, 500], [300, 100]]] as Array<Array<[number, number]>>) {
      const up = placeRoadLabels([street("Mill Road", points)], flat, VIEW, wide)[0]!;
      expect(Math.cos(up.angle)).toBeGreaterThanOrEqual(-1e-12);
      expect(Math.abs(Math.sin(up.angle))).toBeCloseTo(1, 12);
    }
  });

  it("leaves out a street too short for its name, and one off the screen", () => {
    expect(placeRoadLabels([street("Mill Road", [[100, 300], [160, 300]])], flat, VIEW, wide)).toEqual([]);
    expect(placeRoadLabels([street("Mill Road", [[900, 300], [1400, 300]])], flat, VIEW, wide)).toEqual([]);
    expect(placeRoadLabels([street("Mill Road", [[100, -50], [700, -50]])], flat, VIEW, wide)).toEqual([]);
  });

  it("does not write a name round a sharp bend", () => {
    // 60 along, then straight up: the middle of the street is the corner itself.
    const bent = placeRoadLabels([street("Mill Road", [[300, 300], [360, 300], [360, 240]])], flat, VIEW, wide);
    expect(bent).toEqual([]);
  });

  it("repeats the name along a long street, well apart", () => {
    const labels = placeRoadLabels([street("Mill Road", [[20, 300], [780, 300]])], flat, { width: 800, height: 600 }, wide);
    expect(labels.length).toBe(1);
    const long = placeRoadLabels([street("Mill Road", [[20, 300], [1980, 300]])], flat, { width: 2000, height: 600 }, wide);
    expect(long.length).toBeGreaterThanOrEqual(3);
    const xs = long.map((l) => l.x).sort((a, b) => a - b);
    for (let i = 1; i < xs.length; i += 1) expect(xs[i]! - xs[i - 1]!).toBeGreaterThanOrEqual(ROAD_LABEL_REPEAT_PX);
  });

  it("never writes one name over another: the earlier street keeps its name", () => {
    const first = street("Mill Road", [[100, 300], [400, 300]], 14);
    const crossing = street("Quay Lane", [[250, 150], [250, 450]]);
    const labels = placeRoadLabels([first, crossing], flat, VIEW, wide);
    expect(labels[0]).toMatchObject({ name: "Mill Road", x: 250, y: 300 });
    const quay = labels.find((l) => l.name === "Quay Lane");
    // It is moved along its own street, away from the crossing, or left out.
    if (quay !== undefined) expect(Math.abs(quay.y - 300)).toBeGreaterThan(15);
    const far = street("Quay Lane", [[600, 150], [600, 450]]);
    expect(placeRoadLabels([first, far], flat, VIEW, wide).map((l) => l.name)).toEqual(["Mill Road", "Quay Lane"]);
  });

  it("skips the spots of a street that cannot be put on the screen, and takes one that can", () => {
    const project = (p: { x: number; y: number }) => (p.x < 0 ? { kind: "view-error" as const, message: "behind" } : p);
    const labels = placeRoadLabels([street("Mill Road", [[-500, 300], [100, 300], [500, 300]])], project as never, VIEW, wide);
    expect(labels).toHaveLength(1);
    // The street's middle is at x = 0, where the name's first half cannot be placed. The name
    // stands on another of the street's spots, a whole number of steps from the middle.
    expect(labels[0]!.x).toBeGreaterThan(27);
    expect((labels[0]!.x / ROAD_LABEL_SPOT_STEP) % 1).toBeCloseTo(0, 9);
  });

  it("keeps a name on its spot of the street when the view moves, turns or zooms", () => {
    // The view as a function of the map: a shift, a turn and a zoom. The street is long, so the
    // name has many spots; where it stands on the map must not depend on the view.
    const long = street("Mill Road", [[0, 0], [400, 60], [900, 40], [1500, 200]]);
    const viewOf = (dx: number, dy: number, turn: number, zoom: number) => {
      const cos = Math.cos(turn);
      const sin = Math.sin(turn);
      const to = (p: { x: number; y: number }) => ({
        x: 400 + ((p.x - dx) * cos - (p.y - dy) * sin) * zoom,
        y: 300 + ((p.x - dx) * sin + (p.y - dy) * cos) * zoom,
      });
      const back = (s: { x: number; y: number }) => {
        const ux = (s.x - 400) / zoom;
        const uy = (s.y - 300) / zoom;
        return { x: dx + ux * cos + uy * sin, y: dy - ux * sin + uy * cos };
      };
      return { to, back };
    };
    const onMap = (dx: number, dy: number, turn: number, zoom: number): string[] => {
      const view = viewOf(dx, dy, turn, zoom);
      return placeRoadLabels([long], view.to, VIEW, wide).map((l) => {
        const p = view.back(l);
        return `${Math.round(p.x)},${Math.round(p.y)}`;
      });
    };
    const first = onMap(700, 80, 0, 1);
    expect(first.length).toBeGreaterThan(0);
    // A small move or turn: every name still shown is on a spot it had before.
    for (const [dx, dy, turn] of [[703, 80, 0], [712, 84, 0], [700, 80, 0.05], [690, 70, -0.1]] as const) {
      const now = onMap(dx, dy, turn, 1);
      expect(now.length).toBeGreaterThan(0);
      for (const spot of now) expect(first, `${dx} ${dy} ${turn}`).toContain(spot);
    }
    // Any view at all: a name is on one of the street's fixed spots (a whole number of steps
    // along the street from its middle), never between two.
    const lengths = [0, Math.hypot(400, 60), 0, 0];
    lengths[2] = lengths[1]! + Math.hypot(500, 20);
    lengths[3] = lengths[2]! + Math.hypot(600, 160);
    const total = lengths[3]!;
    const alongOf = (p: { x: number; y: number }): number => {
      let best = Infinity;
      let at = 0;
      for (let i = 1; i < long.points.length; i++) {
        const a = long.points[i - 1]!;
        const b = long.points[i]!;
        const span = lengths[i]! - lengths[i - 1]!;
        const t = Math.min(1, Math.max(0, ((p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y)) / (span * span)));
        const d = Math.hypot(p.x - (a.x + (b.x - a.x) * t), p.y - (a.y + (b.y - a.y) * t));
        if (d < best) {
          best = d;
          at = lengths[i - 1]! + span * t;
        }
      }
      return at;
    };
    for (const [dx, dy, turn, zoom] of [[300, 40, 0.3, 1.6], [1100, 90, -0.7, 0.8], [760, 50, 2.1, 2.5]] as const) {
      const view = viewOf(dx, dy, turn, zoom);
      const labels = placeRoadLabels([long], view.to, VIEW, wide);
      for (const label of labels) {
        const steps = (alongOf(view.back(label)) - total / 2) / ROAD_LABEL_SPOT_STEP;
        expect(Math.abs(steps - Math.round(steps)), `${dx} ${zoom}`).toBeLessThan(0.05);
      }
    }
  });
});

describe("drawing street names", () => {
  function camera() {
    const made = createCamera({ centerX: 150, centerY: 60, zoom: 2, rotationDegrees: 0, viewportWidth: 800, viewportHeight: 600 });
    if (isViewError(made)) throw new Error(made.message);
    return made;
  }

  it("writes each name once on its street, turned with it, text over a soft edge", () => {
    const rec = new RecordingCanvas();
    const cam = camera();
    expect(drawRoadLabels(rec, loaded(), DEFAULT_STYLE, cam, (p) => worldToScreen(cam, p))).toEqual([]);
    const texts = rec.findCalls("drawText");
    const names = texts.map((c) => c.args[0]);
    // Four copies for the edge and one for the text, per name.
    expect(names.filter((n) => n === "Mill Road")).toHaveLength(5);
    expect(names.filter((n) => n === "Quay Lane")).toHaveLength(5);
    expect(texts.every((c) => c.args[4] === "center")).toBe(true);
    const main = texts.filter((c) => c.state.fillColor === DEFAULT_STYLE.placeLabelTextColor);
    expect(main).toHaveLength(2);
    // Mill Road lies across the screen, Quay Lane down it: two different turns.
    expect(rec.findCalls("rotate").map((c) => Math.abs(c.args[0] as number) > 1)).toContain(true);
    expect(rec.findCalls("rotate").map((c) => c.args[0])).toContain(0);
  });

  it("draws and measures nothing for a map with no named road", () => {
    const rec = new RecordingCanvas();
    const cam = camera();
    const plain = loaded(file().replace(/,"name":"[^"]*"/g, ""));
    expect(drawRoadLabels(rec, plain, DEFAULT_STYLE, cam, (p) => worldToScreen(cam, p))).toEqual([]);
    expect(rec.getCalls()).toEqual([]);
  });
});

describe("street names in a view that follows a moving player", () => {
  function camera() {
    const made = createCamera({ centerX: 150, centerY: 60, zoom: 2, rotationDegrees: 0, viewportWidth: 800, viewportHeight: 600 });
    if (isViewError(made)) throw new Error(made.message);
    return made;
  }

  it("writes each name once onto a layer of its own and then only draws that picture", () => {
    const rec = new RecordingCanvas();
    const cam = camera();
    const draw = () => drawRoadLabels(rec, loaded(), DEFAULT_STYLE, cam, (p) => worldToScreen(cam, p), { moving: true });
    expect(draw()).toEqual([]);
    // No text on the view itself: two pictures, one per name.
    expect(rec.findCalls("drawText")).toHaveLength(0);
    expect(rec.findCalls("drawImage")).toHaveLength(2);
    const layers = rec.getLayers();
    expect(layers).toHaveLength(2);
    const written = layers.map((l) => l.canvas.findCalls("drawText").map((c) => c.args[0]));
    expect(written.map((w) => w.length)).toEqual([5, 5]);
    expect(written.map((w) => w[0]).sort()).toEqual(["Mill Road", "Quay Lane"]);
    // The next frames make no new layer and write no text again.
    draw();
    draw();
    expect(rec.getLayers()).toHaveLength(2);
    expect(rec.findCalls("drawImage")).toHaveLength(6);
    expect(layers.map((l) => l.canvas.findCalls("drawText").length)).toEqual([5, 5]);
  });

  it("looks only at the streets with a road in sight", () => {
    const cam = camera();
    const draw = (roadIds: string[]) => {
      const rec = new RecordingCanvas();
      drawRoadLabels(rec, loaded(), DEFAULT_STYLE, cam, (p) => worldToScreen(cam, p), { roadIds: new Set(roadIds) });
      return [...new Set(rec.findCalls("drawText").map((c) => c.args[0]))];
    };
    expect(draw(["q1"])).toEqual(["Quay Lane"]);
    expect(draw(["m3"])).toEqual(["Mill Road"]);
    expect(draw(["plain"])).toEqual([]);
  });

  it("places no more names than it is told", () => {
    const many: NamedStreet[] = Array.from({ length: 12 }, (_, i) => ({
      name: `Street ${i}`,
      width: 8,
      points: [
        { x: 50, y: 40 + i * 45 },
        { x: 750, y: 40 + i * 45 },
      ],
    }));
    expect(placeRoadLabels(many, flat, VIEW, wide, 11, 5)).toHaveLength(5);
    expect(placeRoadLabels(many, flat, VIEW, wide).length).toBe(12);
  });

  it("gives the projection the height of the road at each point of a raised street", () => {
    const raised = loaded(file().replace('{"id":"c","x":200,"y":0}', '{"id":"c","x":200,"y":0,"elevation":12}'));
    const mill = namedStreets(raised).find((s) => s.name === "Mill Road")!;
    expect(mill.points.map((p) => p.height ?? 0).sort((a, b) => a - b)).toEqual([0, 0, 0, 12]);
    const heights: number[] = [];
    placeRoadLabels([mill], (p, h) => (heights.push(h), p), VIEW, wide);
    // The spots lie between the street's points, so each gets the height of the road there:
    // above the ground towards the raised end, and nowhere above the highest point.
    expect(Math.max(...heights)).toBeGreaterThan(0);
    expect(Math.max(...heights)).toBeLessThanOrEqual(12);
    expect(heights).toContain(0);
  });
});

describe("the roadLabels option of the tilted view", () => {
  const position = { x: 150, y: 0, headingDegrees: 0 };
  const texts = (roadLabels?: boolean) => {
    const view = TiltedView.create(loaded(), { width: 800, height: 600, ...(roadLabels === undefined ? {} : { roadLabels }) });
    if (isViewError(view)) throw new Error(view.message);
    const rec = new RecordingCanvas();
    view.draw(rec, { position }, 0);
    return rec.getLayers().flatMap((l) => l.canvas.findCalls("drawText").map((c) => c.args[0]));
  };

  it("writes the street names by default and leaves them out for `false`", () => {
    expect(texts()).toContain("Mill Road");
    expect(texts(true)).toContain("Mill Road");
    expect(texts(false)).toEqual([]);
  });
});

describe("the roadLabels option of the full map", () => {
  const names = (options: { roadLabels?: boolean; tilted?: boolean }) => {
    const view = FullMap.create(loaded(), { width: 800, height: 600, ...options });
    if (isViewError(view)) throw new Error(view.message);
    const rec = new RecordingCanvas();
    view.draw(rec, { position: { x: 150, y: 0, headingDegrees: 0 } }, 0);
    return [...rec.findCalls("drawText"), ...rec.getLayers().flatMap((l) => l.canvas.findCalls("drawText"))].map((c) => c.args[0]);
  };

  it("writes the street names by default, flat and tilted, and leaves them out for `false`", () => {
    for (const tilted of [false, true]) {
      expect(names({ tilted }), String(tilted)).toContain("Mill Road");
      expect(names({ tilted, roadLabels: false }), String(tilted)).not.toContain("Mill Road");
    }
  });
});

describe("street names and place labels", () => {
  const long: NamedStreet = { name: "Mill Road", width: 8, points: [{ x: 50, y: 300 }, { x: 750, y: 300 }] };
  /** True when the name's box (as wide as the name, as high as the font) overlaps the rectangle. */
  const overlaps = (label: { x: number; y: number; width: number; height: number }, rect: { x: number; y: number; width: number; height: number }): boolean =>
    label.x + label.width / 2 > rect.x && label.x - label.width / 2 < rect.x + rect.width && label.y + label.height / 2 > rect.y && label.y - label.height / 2 < rect.y + rect.height;

  it("moves a name along its street, away from a place label that lies on the middle of it", () => {
    const free = placeRoadLabels([long], flat, VIEW, wide);
    expect(free[0]).toMatchObject({ x: 400, y: 300 });
    const rect = { x: 360, y: 290, width: 90, height: 20 };
    const moved = placeRoadLabels([long], flat, VIEW, wide, 11, 60, { rects: [rect] });
    expect(moved.length).toBeGreaterThanOrEqual(1);
    for (const label of moved) {
      expect(label.y).toBe(300);
      expect(overlaps(label, rect)).toBe(false);
    }
    expect(moved[0]!.x).not.toBe(400);
  });

  it("keeps clear of a place marker, and leaves a name out when its whole street is covered", () => {
    const marker = { x: 400, y: 300, r: 9 };
    const moved = placeRoadLabels([long], flat, VIEW, wide, 11, 60, { discs: [marker] });
    for (const label of moved) expect(Math.abs(label.x - 400)).toBeGreaterThan(label.width / 2);
    const short: NamedStreet = { name: "Mill Road", width: 8, points: [{ x: 300, y: 300 }, { x: 420, y: 300 }] };
    expect(placeRoadLabels([short], flat, VIEW, wide)).toHaveLength(1);
    expect(placeRoadLabels([short], flat, VIEW, wide, 11, 60, { rects: [{ x: 290, y: 285, width: 140, height: 30 }] })).toEqual([]);
  });

  it("moves off a spot that something stands in front of, and leaves the name out when the whole street is hidden", () => {
    const plain = placeRoadLabels([long], flat, VIEW, wide);
    expect(plain[0]!.x).toBe(400);
    // A building in front of the middle of the street, 120 wide on the screen.
    const building = (x: number, y: number): boolean => x >= 340 && x <= 460 && y >= 250 && y <= 310;
    const moved = placeRoadLabels([long], flat, VIEW, wide, 11, 60, { covered: building });
    expect(moved.length).toBeGreaterThan(0);
    for (const label of moved) {
      expect(label.x - label.width / 2 > 460 || label.x + label.width / 2 < 340, String(label.x)).toBe(true);
    }
    expect(placeRoadLabels([long], flat, VIEW, wide, 11, 60, { covered: () => true })).toEqual([]);
    // A building beside the street, not on it, changes nothing.
    expect(placeRoadLabels([long], flat, VIEW, wide, 11, 60, { covered: (_x, y) => y < 280 })).toEqual(plain);
  });

  it("in a view, writes no street name under a place label or its marker", () => {
    // A place in the middle of Mill Road: its marker and its label lie on the street.
    const text = file({ places: [{ id: "p", name: "Clock Hall", category: "civic", x: 150, y: 0 }] });
    const map = loaded(text);
    const view = FullMap.create(map, { width: 800, height: 600 });
    if (isViewError(view)) throw new Error(view.message);
    const rec = new RecordingCanvas();
    view.draw(rec, { position: { x: 20, y: 140, headingDegrees: 0 } }, 0);
    const calls = rec.getLayers().flatMap((l) => l.canvas.getCalls());
    // The place label: the rectangle drawn just before the text "Clock Hall".
    const at = calls.findIndex((c) => c.op === "drawText" && c.args[0] === "Clock Hall");
    expect(at).toBeGreaterThan(0);
    const corners = calls.slice(0, at).filter((c) => c.op === "moveTo" || c.op === "lineTo").slice(-4);
    const xs = corners.map((c) => c.args[0] as number);
    const ys = corners.map((c) => c.args[1] as number);
    const rect = { x: Math.min(...xs), y: Math.min(...ys), width: Math.max(...xs) - Math.min(...xs), height: Math.max(...ys) - Math.min(...ys) };
    // The street name: where its text is written (after a translate to its middle).
    const name = calls.findIndex((c) => c.op === "drawText" && c.args[0] === "Mill Road" && c.state.fillColor === DEFAULT_STYLE.placeLabelTextColor);
    expect(name).toBeGreaterThan(0);
    expect(name).toBeLessThan(at);
    const moved = calls.slice(0, name).filter((c) => c.op === "translate").pop()!;
    const label = { x: moved.args[0] as number, y: moved.args[1] as number, width: 60, height: 11 };
    expect(overlaps(label, rect)).toBe(false);
  });
});
