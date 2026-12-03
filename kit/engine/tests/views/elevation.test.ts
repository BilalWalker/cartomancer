import { describe, expect, it } from "vitest";

import { Engine, saveMap, type EngineMap, type MapFile, type Route } from "../../src/index.js";
import { createCamera } from "../../src/views/camera.js";
import { elevationAt, hasElevation, playerElevation, roadElevationAt, roadEndElevations } from "../../src/views/elevation.js";
import { RecordingCanvas } from "../../src/views/recording-canvas.js";
import { DEFAULT_STYLE } from "../../src/views/style.js";
import { drawTiltedDestinationMarker, drawTiltedPlaceMarkers, drawTiltedPlayerMarker, drawTiltedRouteLine } from "../../src/views/tilted-ground.js";
import { projectTilted } from "../../src/views/tilted-projection.js";
import { DECK_THICKNESS, drawTiltedRoadShapes, tiltedRoadPieces } from "../../src/views/tilted-roads.js";
import { isViewError } from "../../src/views/view-errors.js";

const TILT = 50;

/** A road from the ground at (0,0) up to 10 units at (100,0), level to (200,0), and a side road on the ground. */
function file(elevations: [unknown, unknown, unknown] = [undefined, 10, 10]): string {
  const node = (id: string, x: number, y: number, elevation: unknown) =>
    elevation === undefined ? { id, x, y } : { id, x, y, elevation };
  return JSON.stringify({
    formatVersion: 1,
    nodes: [node("a", 0, 0, elevations[0]), node("b", 100, 0, elevations[1]), node("c", 200, 0, elevations[2]), node("d", 0, 80, undefined)],
    roads: [
      { id: "ramp", fromNodeId: "a", toNodeId: "b", width: 10, kind: "main" },
      { id: "deck", fromNodeId: "b", toNodeId: "c", width: 10, kind: "main" },
      { id: "side", fromNodeId: "a", toNodeId: "d", width: 8, kind: "side" },
    ],
    places: [],
    blockedAreas: [],
    props: [],
    style: { colors: {}, lineStyles: {} },
  });
}

function loaded(elevations?: [unknown, unknown, unknown]): EngineMap {
  const engine = new Engine();
  const result = engine.loadMap(file(elevations));
  if ("errors" in result) throw new Error(JSON.stringify(result.errors));
  return engine.getMap()!;
}

function view() {
  const camera = createCamera({ centerX: 100, centerY: 30, zoom: 2, rotationDegrees: 0, viewportWidth: 600, viewportHeight: 400 });
  if (isViewError(camera)) throw new Error(camera.message);
  return { camera, tiltAngleDegrees: TILT };
}

function at(x: number, y: number, height: number) {
  const s = projectTilted({ x, y }, height, TILT, view().camera);
  if (isViewError(s)) throw new Error(s.message);
  return s;
}

describe("node elevation in a map file", () => {
  it("is optional, kept by the loader and written back by saveMap", () => {
    const map = loaded();
    expect(map.nodes.map((n) => n.elevation)).toEqual([undefined, 10, 10, undefined]);
    const saved = JSON.parse(saveMap(map)) as MapFile;
    expect(saved.nodes[0]).not.toHaveProperty("elevation");
    expect(saved.nodes[1]).toMatchObject({ elevation: 10 });
  });

  it("is refused when it is not a finite number of 0 or more", () => {
    for (const bad of ["high", -1, null]) {
      const result = new Engine().loadMap(file([undefined, bad, 10]));
      expect(result, String(bad)).toHaveProperty("errors");
    }
    expect(new Engine().loadMap(file([0, 10, 10]))).not.toHaveProperty("errors");
  });
});

describe("heights of roads", () => {
  it("knows whether a map has any, and the ends of each road", () => {
    expect(hasElevation(loaded())).toBe(true);
    expect(hasElevation(loaded([undefined, undefined, undefined]))).toBe(false);
    expect(hasElevation(loaded([0, 0, 0]))).toBe(false);
    const map = loaded();
    expect(roadEndElevations(map, "ramp")).toEqual([0, 10]);
    expect(roadEndElevations(map, "deck")).toEqual([10, 10]);
    expect(roadEndElevations(map, "side")).toEqual([0, 0]);
    expect(roadEndElevations(map, "nowhere")).toEqual([0, 0]);
  });

  it("rises evenly along a road", () => {
    const map = loaded();
    expect(roadElevationAt(map, "ramp", { x: 0, y: 0 })).toBe(0);
    expect(roadElevationAt(map, "ramp", { x: 25, y: 3 })).toBeCloseTo(2.5, 9);
    expect(roadElevationAt(map, "ramp", { x: 100, y: 0 })).toBe(10);
    expect(roadElevationAt(map, "deck", { x: 150, y: 0 })).toBe(10);
    expect(roadElevationAt(map, "ramp", { x: -50, y: 0 })).toBe(0);
  });

  it("gives the height under a point on a road, and 0 beside it", () => {
    const map = loaded();
    expect(elevationAt(map, { x: 150, y: 0 })).toBe(10);
    expect(elevationAt(map, { x: 50, y: 4 })).toBeCloseTo(5, 9);
    expect(elevationAt(map, { x: 150, y: 5.5 })).toBe(0);
    expect(elevationAt(map, { x: 0, y: 40 })).toBe(0);
    expect(elevationAt(loaded([undefined, undefined, undefined]), { x: 150, y: 0 })).toBe(0);
  });
});

describe("raised roads in a tilted view", () => {
  it("draws a road's ends at their heights, and a ground road where it always was", () => {
    const { pieceMap } = tiltedRoadPieces(loaded(), ["ramp", "deck", "side"], view(), true);
    const nodes = new Map(pieceMap.nodes.map((n) => [n.id, n]));
    const end = (id: string): { x: number; y: number } => nodes.get(id)!;
    // The whole of each road is in view, so its first piece starts and its last piece ends on its nodes.
    const last = (road: string): string => {
      const ids = pieceMap.roads.filter((r) => r.id === road || r.id.startsWith(`${road}#`)).map((r) => r.id);
      return `${ids[ids.length - 1]}:b`;
    };
    for (const [id, x, y, h] of [["ramp:a", 0, 0, 0], [last("ramp"), 100, 0, 10], ["deck:a", 100, 0, 10], [last("deck"), 200, 0, 10]] as const) {
      const exact = at(x, y, h);
      expect(end(id).x, id).toBeCloseTo(exact.x, 6);
      expect(end(id).y, id).toBeCloseTo(exact.y, 6);
    }
    // Raised means higher on the screen than the same point on the ground.
    expect(end("deck:a").y).toBeLessThan(at(100, 0, 0).y - 5);
    const flat = tiltedRoadPieces(loaded([undefined, undefined, undefined]), ["side"], view(), true).pieceMap;
    const raisedSide = pieceMap.roads.filter((r) => r.id.startsWith("side"));
    expect(raisedSide.map((r) => r.id)).toEqual(flat.roads.map((r) => r.id));
    for (const node of flat.nodes) expect(nodes.get(node.id)).toEqual(node);
  });

  it("lays the route line on the raised road when it is given the map", () => {
    const route: Route = {
      parts: [
        { roadId: "ramp", direction: "forward", start: { x: 50, y: 0 }, end: { x: 100, y: 0 } },
        { roadId: "deck", direction: "forward", start: { x: 100, y: 0 }, end: { x: 180, y: 0 } },
      ],
      lengthWorldUnits: 130,
      destination: { point: { x: 180, y: 0 } },
    };
    const points = (map?: EngineMap): { x: number; y: number }[] => {
      const rec = new RecordingCanvas();
      expect(drawTiltedRouteLine(rec, route, DEFAULT_STYLE, view(), map)).toEqual([]);
      const calls = rec.getCalls().filter((c) => c.op === "moveTo" || c.op === "lineTo");
      return calls.slice(0, 3).map((c) => ({ x: c.args[0] as number, y: c.args[1] as number }));
    };
    const raised = points(loaded());
    for (const [i, x, h] of [[0, 50, 5], [1, 100, 10], [2, 180, 10]] as const) {
      expect(raised[i]!.x).toBeCloseTo(at(x, 0, h).x, 6);
      expect(raised[i]!.y).toBeCloseTo(at(x, 0, h).y, 6);
    }
    // Without the map, and on a map with no raised road, the line lies on the ground as before.
    const ground = points();
    expect(points(loaded([undefined, undefined, undefined]))).toEqual(ground);
    expect(ground[1]!.y).toBeCloseTo(at(100, 0, 0).y, 6);
  });

  it("lifts the vehicle marker by the height it is given", () => {
    const ys = (lift: number): number[] => {
      const rec = new RecordingCanvas();
      drawTiltedPlayerMarker(rec, { x: 150, y: 0, headingDegrees: 0 }, DEFAULT_STYLE, view(), undefined, "vehicle", lift);
      return rec.getCalls().filter((c) => c.op === "moveTo" || c.op === "lineTo").map((c) => c.args[1] as number);
    };
    const ground = ys(0);
    const raised = ys(10);
    expect(raised).toHaveLength(ground.length);
    const shift = at(150, 0, 0).y - at(150, 0, 10).y;
    expect(shift).toBeGreaterThan(5);
    expect(Math.min(...ground) - Math.min(...raised)).toBeGreaterThan(shift * 0.8);
    expect(Math.max(...ground) - Math.max(...raised)).toBeGreaterThan(shift * 0.8);
  });
});

describe("markers on a raised road", () => {
  const arcAt = (rec: RecordingCanvas): { x: number; y: number } => {
    const arc = rec.getCalls().find((c) => c.op === "arc");
    if (arc === undefined) throw new Error("no marker was drawn");
    return { x: arc.args[0] as number, y: arc.args[1] as number };
  };
  const close = (got: { x: number; y: number }, want: { x: number; y: number }): void => {
    expect(got.x).toBeCloseTo(want.x, 6);
    expect(got.y).toBeCloseTo(want.y, 6);
  };

  it("puts the destination marker at the height of the road the route ends on", () => {
    const route: Route = {
      parts: [{ roadId: "deck", direction: "forward", start: { x: 100, y: 0 }, end: { x: 180, y: 0 } }],
      lengthWorldUnits: 80,
      destination: { point: { x: 180, y: 0 } },
    };
    const draw = (map?: EngineMap) => {
      const rec = new RecordingCanvas();
      expect(drawTiltedDestinationMarker(rec, route, DEFAULT_STYLE, view(), map)).toEqual([]);
      return arcAt(rec);
    };
    close(draw(loaded()), at(180, 0, 10));
    // Without the map, as before: on the ground.
    close(draw(), at(180, 0, 0));
    // Half way up the ramp the marker is half way up.
    const onRamp: Route = { ...route, parts: [{ roadId: "ramp", direction: "forward", start: { x: 0, y: 0 }, end: { x: 50, y: 0 } }] };
    const rec = new RecordingCanvas();
    drawTiltedDestinationMarker(rec, onRamp, DEFAULT_STYLE, view(), loaded());
    close(arcAt(rec), at(50, 0, 5));
  });

  it("puts the marker of a place that lies on a raised road at the road's height, and no other", () => {
    const place = (x: number, y: number) => ({ id: "pl", name: "P", category: "c", x, y });
    const draw = (x: number, y: number, map?: EngineMap) => {
      const rec = new RecordingCanvas();
      expect(drawTiltedPlaceMarkers(rec, DEFAULT_STYLE, [place(x, y)], view(), map)).toEqual([]);
      return arcAt(rec);
    };
    const map = loaded();
    close(draw(150, 2, map), at(150, 2, 10));
    close(draw(150, 2), at(150, 2, 0));
    // Beside the deck (the road is 10 wide) the place is on the ground under it.
    close(draw(150, 30, map), at(150, 30, 0));
    // On the side road, which is on the ground.
    close(draw(0, 40, map), at(0, 40, 0));
    // A map with no raised point draws as before.
    close(draw(150, 2, loaded([undefined, undefined, undefined])), at(150, 2, 0));
  });
});

describe("a raised road over a road on the ground", () => {
  // The deck runs level at 10 from (0,0) to (200,0); a street on the ground
  // passes under it at x = 100 with no point shared: an overpass.
  function overpass(): EngineMap {
    const engine = new Engine();
    const result = engine.loadMap(
      JSON.stringify({
        formatVersion: 1,
        nodes: [
          { id: "a", x: 0, y: 0, elevation: 10 },
          { id: "b", x: 200, y: 0, elevation: 10 },
          { id: "s", x: 100, y: -80 },
          { id: "t", x: 100, y: 80 },
        ],
        roads: [
          { id: "deck", fromNodeId: "a", toNodeId: "b", width: 10, kind: "main" },
          { id: "under", fromNodeId: "s", toNodeId: "t", width: 8, kind: "side" },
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

  it("draws the deck, outline then fill, after the road below it", () => {
    const map = overpass();
    const colours = (pass: "outlines" | "fills"): string[] => {
      const rec = new RecordingCanvas();
      expect(drawTiltedRoadShapes(rec, map, ["deck", "under"], view(), DEFAULT_STYLE, pass)).toEqual([]);
      return rec.findCalls("fill").map((c) => c.state.fillColor);
    };
    // The outline pass holds only the road on the ground.
    expect(colours("outlines")).toEqual([DEFAULT_STYLE.roadOutlineColor]);
    // The fill pass: the lower road, then the deck's slab and its outline, then the deck.
    expect(colours("fills")).toEqual([
      DEFAULT_STYLE.roadColors.side,
      DEFAULT_STYLE.roadOutlineColor,
      DEFAULT_STYLE.roadOutlineColor,
      DEFAULT_STYLE.roadColors.main,
    ]);
  });

  it("draws the slab of the deck as the outline again, a deck's thickness lower", () => {
    const map = overpass();
    const rec = new RecordingCanvas();
    drawTiltedRoadShapes(rec, map, ["deck"], view(), DEFAULT_STYLE, "fills");
    const points = rec.getCalls().filter((c) => c.op === "moveTo" || c.op === "lineTo").map((c) => ({ x: c.args[0] as number, y: c.args[1] as number }));
    // The first shape is the slab, the second the outline: same corners in x, each lower on the screen.
    const slab = points.slice(0, 4);
    const outline = points.slice(4, 8);
    slab.forEach((p, i) => {
      expect(p.y).toBeGreaterThan(outline[i]!.y);
      expect(Math.abs(p.x - outline[i]!.x)).toBeLessThan(2);
    });
    // By the thickness: a corner of the slab is where the same corner projects 1.6 lower.
    const lower = at(0, 0, 10 - DECK_THICKNESS).y - at(0, 0, 10).y;
    expect(slab[0]!.y - outline[0]!.y).toBeGreaterThan(lower * 0.5);
    expect(slab[0]!.y - outline[0]!.y).toBeLessThan(lower * 2);
  });

  it("draws a map with no raised road in the two passes as before", () => {
    const flat = loaded([undefined, undefined, undefined]);
    const rec = new RecordingCanvas();
    drawTiltedRoadShapes(rec, flat, ["ramp", "deck", "side"], view(), DEFAULT_STYLE, "fills");
    expect(rec.findCalls("fill").map((c) => c.state.fillColor)).not.toContain(DEFAULT_STYLE.roadOutlineColor);
  });

  it("puts the player at the height of the road its route runs along, under the deck and on it", () => {
    const map = overpass();
    const crossing = { x: 100, y: 0 };
    const along = (roadId: string): Route => ({
      parts: [{ roadId, direction: "forward", start: crossing, end: { x: 100, y: 60 } }],
      lengthWorldUnits: 60,
      destination: { point: { x: 100, y: 60 } },
    });
    expect(playerElevation(map, crossing, along("under"))).toBe(0);
    expect(playerElevation(map, crossing, along("deck"))).toBe(10);
    // Off the routed road, and without a route, the nearest road decides as before.
    expect(playerElevation(map, { x: 30, y: 0 }, along("under"))).toBe(10);
    expect(playerElevation(map, { x: 100, y: 50 })).toBe(0);
    expect(playerElevation(map, { x: 30, y: 0 })).toBe(elevationAt(map, { x: 30, y: 0 }));
    // A map with no raised point: always the ground.
    expect(playerElevation(loaded([undefined, undefined, undefined]), { x: 50, y: 0 })).toBe(0);
  });
});
