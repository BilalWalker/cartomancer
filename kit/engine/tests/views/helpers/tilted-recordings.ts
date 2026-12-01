// Scenarios for the Tilted_View recordings. Each scenario draws one frame of a
// TiltedView on a RecordingCanvas; the calls and notices are stored as JSON
// under tests/views/fixtures/recordings/ (see record-tilted-fixtures.ts). The
// fixtures were written from tilted-view.ts before Block_Drawing was
// extracted, so a later run can be compared with them.

import { Engine } from "../../../src/engine.js";
import { parseMap } from "../../../src/map-loader.js";
import type { EngineMap, Position, PropData, Route } from "../../../src/types.js";
import { RecordingCanvas, type RecordedCall } from "../../../src/views/recording-canvas.js";
import { TiltedView } from "../../../src/views/tilted-view.js";
import { isViewError, type Notice } from "../../../src/views/view-errors.js";
import { townMapText } from "../../../../demo/src/town-map.js";
import { smallTown } from "./small-town.js";

/** What a scenario stores: whether a frame was drawn, its notices and every call. */
export interface TiltedRecording {
  drew: boolean;
  notices: string[];
  calls: RecordedCall[];
}

interface Scenario {
  name: string;
  map: EngineMap;
  position: Position;
  tiltDegrees?: number;
  zoom?: number;
  width?: number;
  height?: number;
  route?: Route;
  destinationPlaceId?: string;
}

function loadTown(): EngineMap {
  const result = parseMap(townMapText);
  if (!("map" in result)) throw new Error(result.errors.map((e) => e.message).join("; "));
  return result.map;
}

function townRoute(position: Position): Route {
  const engine = new Engine();
  const loaded = engine.loadMap(townMapText);
  if (!("map" in loaded)) throw new Error("the Town_Map did not load");
  const fed = engine.feedPosition(position, 0);
  if (fed !== undefined) throw new Error("the position was refused");
  const route = engine.setDestination({ placeId: "p-market" });
  if (!("parts" in route)) throw new Error("no route to the Market");
  return route;
}

function block(id: string, x: number, y: number, w: number, h: number, rot: number, extra: Partial<PropData> = {}): PropData {
  return { id, kind: "building", x, y, width: w, height: h, rotationDegrees: rot, ...extra };
}

/** A handful of blocks: separate, rotated, touching, flat (height 0), tall, and one around the eye. */
function blocksMap(): EngineMap {
  const props: PropData[] = [
    block("b-far", 10, -60, 14, 10, 0),
    block("b-rot", -25, -30, 12, 8, 30, { kind: "tower" }),
    block("b-touch-a", 30, -20, 10, 10, 0),
    block("b-touch-b", 40, -20, 10, 20, 0, { kind: "house" }),
    block("b-flat", -10, -10, 8, 8, 0, { blockHeight: 0 }),
    block("b-tall", 20, 20, 8, 8, 45, { blockHeight: 60 }),
    block("b-wall", -40, 10, 6, 30, 90, { kind: "wall-block" }),
    { id: "t1", kind: "tree", x: 5, y: 5, width: 6, height: 6, rotationDegrees: 0 },
  ];
  return { ...smallTown(), props };
}

/** A huge block under the player, so some of its corners fall under the near clip. */
function nearClipMap(): EngineMap {
  const props: PropData[] = [
    block("b-huge", 0, 0, 900, 900, 0),
    block("b-ahead", 0, -40, 10, 10, 0),
  ];
  return { ...smallTown(), props };
}

function scenarios(): Scenario[] {
  const townPosition: Position = { x: 300, y: 150, headingDegrees: 0 };
  const route = townRoute(townPosition);
  const town = loadTown();
  const origin = (headingDegrees: number): Position => ({ x: 0, y: 0, headingDegrees });
  return [
    { name: "town-default", map: town, position: townPosition, zoom: 1, route, destinationPlaceId: "p-market" },
    { name: "town-tilt-20", map: town, position: townPosition, zoom: 1, tiltDegrees: 20, route, destinationPlaceId: "p-market" },
    {
      name: "town-tilt-70-heading-90",
      map: town,
      position: { x: 300, y: 150, headingDegrees: 90 },
      zoom: 1,
      tiltDegrees: 70,
      route,
      destinationPlaceId: "p-market",
    },
    { name: "blocks-default", map: blocksMap(), position: origin(0) },
    { name: "blocks-tilt-25-heading-30", map: blocksMap(), position: origin(30), tiltDegrees: 25 },
    { name: "blocks-tilt-60-heading-200", map: blocksMap(), position: origin(200), tiltDegrees: 60, zoom: 3 },
    { name: "near-clip-tilt-70", map: nearClipMap(), position: origin(0), tiltDegrees: 70, zoom: 1 },
    { name: "near-clip-tilt-45-heading-135", map: nearClipMap(), position: origin(135), tiltDegrees: 45, zoom: 2 },
    { name: "no-blocks", map: smallTown(), position: origin(0) },
  ];
}

/** The names of all scenarios, in the order they are stored. */
export function tiltedScenarioNames(): string[] {
  return scenarios().map((s) => s.name);
}

/** Draws one frame of the named scenario on a RecordingCanvas and returns what was recorded. */
export function recordTiltedScenario(name: string): TiltedRecording {
  const scenario = scenarios().find((s) => s.name === name);
  if (scenario === undefined) throw new Error(`no scenario named ${name}`);
  const view = TiltedView.create(scenario.map, {
    width: scenario.width ?? 400,
    height: scenario.height ?? 300,
    zoom: scenario.zoom,
  });
  if (isViewError(view)) throw new Error(view.message);
  if (scenario.tiltDegrees !== undefined) {
    const error = view.setTiltAngle(scenario.tiltDegrees);
    if (error) throw new Error(error.message);
  }
  const canvas = new RecordingCanvas();
  const result = view.draw(
    canvas,
    { position: scenario.position, remainingRoute: scenario.route, destinationPlaceId: scenario.destinationPlaceId },
    0,
  );
  if (isViewError(result)) throw new Error(result.message);
  return {
    drew: result.drew,
    notices: result.notices.map((n: Notice) => n.message),
    calls: canvas.getCalls().map((c) => JSON.parse(JSON.stringify(c)) as RecordedCall),
  };
}
