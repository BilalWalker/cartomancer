import { describe, expect, it } from "vitest";

import { Engine, saveMap, type MapFile, type PlaceData } from "../src/index.js";
import { createCamera } from "../src/views/camera.js";
import { drawPlaceMarkers } from "../src/views/layers-places.js";
import { ICON_BADGE_RADIUS_PX, PLACE_ICONS, fillPlaceIcon, isPlaceIcon } from "../src/views/place-icons.js";
import { RecordingCanvas } from "../src/views/recording-canvas.js";
import { DEFAULT_STYLE } from "../src/views/style.js";
import { drawTiltedPlaceMarkers } from "../src/views/tilted-ground.js";
import { isViewError } from "../src/views/view-errors.js";

const CAFE: PlaceData = { id: "cafe", name: "Cafe", category: "food", x: 10, y: -40, icon: "food", color: "#d9703a" };
const PLAIN: PlaceData = { id: "gate", name: "Gate", category: "gate", x: 40, y: -40 };

function file(place: unknown): string {
  return JSON.stringify({
    formatVersion: 1,
    nodes: [],
    roads: [],
    places: [place],
    blockedAreas: [],
    props: [],
    style: { colors: {}, lineStyles: {} },
  });
}

function camera(rotationDegrees = 0) {
  const made = createCamera({ centerX: 20, centerY: -40, zoom: 2, rotationDegrees, viewportWidth: 400, viewportHeight: 300 });
  if (isViewError(made)) throw new Error(made.message);
  return made;
}

describe("place icons", () => {
  it("are six named icons, each a list of closed shapes inside the unit square", () => {
    expect(Object.keys(PLACE_ICONS).sort()).toEqual(["civic", "depot", "food", "park", "shop", "star"]);
    for (const [name, shapes] of Object.entries(PLACE_ICONS)) {
      expect(isPlaceIcon(name)).toBe(true);
      for (const shape of shapes) {
        expect(shape.length, name).toBeGreaterThanOrEqual(3);
        for (const [x, y] of shape) expect(Math.abs(x) <= 1 && Math.abs(y) <= 1, name).toBe(true);
      }
    }
    for (const other of ["", "toString", "rocket", undefined, 4]) expect(isPlaceIcon(other)).toBe(false);
  });

  it("are optional texts on a place that the loader keeps and saveMap writes back", () => {
    const engine = new Engine();
    expect(engine.loadMap(file(CAFE))).not.toHaveProperty("errors");
    expect((JSON.parse(saveMap(engine.getMap()!)) as MapFile).places[0]).toMatchObject({ icon: "food", color: "#d9703a" });
    expect(engine.loadMap(file(PLAIN))).not.toHaveProperty("errors");
    expect(JSON.parse(saveMap(engine.getMap()!)).places[0]).not.toHaveProperty("icon");
    for (const bad of [{ icon: 3 }, { icon: "" }, { color: "" }, { color: 9 }]) {
      expect(new Engine().loadMap(file({ ...CAFE, ...bad })), JSON.stringify(bad)).toHaveProperty("errors");
    }
  });

  it("draw a badge in the place's colour with the icon in the label background colour", () => {
    const rec = new RecordingCanvas();
    expect(drawPlaceMarkers(rec, DEFAULT_STYLE, [CAFE, PLAIN], camera())).toEqual([]);
    const fills = rec.findCalls("fill").map((c) => c.state.fillColor);
    expect(fills).toEqual(["#d9703a", DEFAULT_STYLE.placeLabelBackgroundColor, DEFAULT_STYLE.placeLabelTextColor]);
    const arcs = rec.findCalls("arc");
    expect(arcs[0]!.args.slice(0, 3)).toEqual([10, -40, ICON_BADGE_RADIUS_PX / 2]);
    expect(arcs[1]!.args[2]).toBeLessThan(arcs[0]!.args[2] as number);
  });

  it("give the plain marker for an unknown icon name, and the label text colour without a colour", () => {
    const rec = new RecordingCanvas();
    drawPlaceMarkers(rec, DEFAULT_STYLE, [{ ...CAFE, icon: "rocket" }, { ...CAFE, id: "b", color: undefined }], camera());
    const fills = rec.findCalls("fill").map((c) => c.state.fillColor);
    expect(fills).toEqual([DEFAULT_STYLE.placeLabelTextColor, DEFAULT_STYLE.placeLabelTextColor, DEFAULT_STYLE.placeLabelBackgroundColor]);
  });

  it("stay upright when the camera is turned", () => {
    const points = (turn: number): number[][] => {
      const rec = new RecordingCanvas();
      fillPlaceIcon(rec, "park", 0, 0, 10, turn);
      return [...rec.findCalls("moveTo"), ...rec.findCalls("lineTo")].map((c) => c.args as number[]);
    };
    const upright = points(0);
    // The tree's tip is straight above the centre.
    expect(upright[0]![0]).toBeCloseTo(0, 9);
    expect(upright[0]![1]).toBeLessThan(0);
    const quarter = points(Math.PI / 2);
    expect(quarter[0]![0]).toBeGreaterThan(0);
    expect(quarter[0]![1]).toBeCloseTo(0, 9);
  });

  it("draw the badge and icon in a tilted view at the place's screen point", () => {
    const rec = new RecordingCanvas();
    drawTiltedPlaceMarkers(rec, DEFAULT_STYLE, [CAFE, PLAIN], { camera: camera(), tiltAngleDegrees: 45 });
    const fills = rec.findCalls("fill").map((c) => c.state.fillColor);
    expect(fills).toEqual(["#d9703a", DEFAULT_STYLE.placeLabelBackgroundColor, DEFAULT_STYLE.placeLabelTextColor]);
    expect(rec.findCalls("arc")[0]!.args[2]).toBe(ICON_BADGE_RADIUS_PX);
  });
});
