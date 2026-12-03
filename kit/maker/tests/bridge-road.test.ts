// A road that passes over the roads it crosses: the model command, the
// checks that must not call it a fault, and the Road tool's choice.

import { describe, expect, it } from "vitest";
import { Engine } from "@kit/index.js";

import {
  addBridgePath,
  BRIDGE_CLEAR,
  BRIDGE_HEIGHT,
  BRIDGE_LEVEL,
  BRIDGE_RAMP,
  passesOver,
} from "../src/model/bridge-road.js";
import { runCheck } from "../src/model/check.js";
import { addRoadPath, joinCrossings } from "../src/model/junction.js";
import { documentToText } from "../src/model/serialize.js";
import { createToolState, step } from "../src/model/tool-machine.js";
import type { ToolState } from "../src/model/tool-machine.js";
import type { Document, SnapResult } from "../src/model/types.js";
import { pageText } from "../src/voice.js";
import { emptyDocument } from "./generators.js";

const snap = (x: number, y: number): SnapResult => ({ point: { x, y }, kind: "free" });

/** A street from west to east along y = 300. */
function street(): Document {
  const base: Document = { ...emptyDocument(), size: { width: 800, height: 600 } };
  const made = addRoadPath(base, [snap(100, 300), snap(700, 300)], { kind: "main" });
  if ("error" in made) throw new Error(made.error);
  return made.doc;
}

/** The bridge: north to south across the street at x = 400. */
function bridged(): Document {
  const made = addBridgePath(street(), [snap(400, 60), snap(400, 540)], { kind: "main" });
  if ("error" in made) throw new Error(made.error);
  return made.doc;
}

const heightAtY = (doc: Document): Array<[number, number]> =>
  doc.nodes
    .filter((n) => n.x === 400)
    .map((n): [number, number] => [n.y, n.elevation ?? 0])
    .sort((a, b) => a[0] - b[0]);

describe("a bridge road in the model", () => {
  it("crosses the street without a shared point, and leaves the street as it was", () => {
    const before = street();
    const doc = bridged();
    // The street is still one road between its two points.
    expect(doc.roads.filter((r) => before.roads.some((b) => b.id === r.id))).toEqual(before.roads);
    expect(doc.nodes.filter((n) => before.nodes.some((b) => b.id === n.id))).toEqual(before.nodes);
    const streetIds = new Set(before.nodes.map((n) => n.id));
    for (const road of doc.roads) {
      if (before.roads.some((b) => b.id === road.id)) continue;
      expect(streetIds.has(road.fromNodeId) || streetIds.has(road.toNodeId), road.id).toBe(false);
    }
  });

  it("is level at full height over the crossing, on the ground at both its ends, and climbs without a jump", () => {
    const profile = heightAtY(bridged());
    expect(profile[0]).toEqual([60, 0]);
    expect(profile[profile.length - 1]).toEqual([540, 0]);
    for (const [y, h] of profile) {
      const away = Math.abs(y - 300);
      if (away <= BRIDGE_LEVEL) expect(h, String(y)).toBe(BRIDGE_HEIGHT);
      if (away >= BRIDGE_LEVEL + BRIDGE_RAMP) expect(h, String(y)).toBe(0);
      expect(h).toBeGreaterThanOrEqual(0);
      expect(h).toBeLessThanOrEqual(BRIDGE_HEIGHT);
    }
    // A point at each end of the level part, and none over the crossing itself.
    expect(profile.filter(([, h]) => h === BRIDGE_HEIGHT).map(([y]) => y)).toEqual([300 - BRIDGE_LEVEL, 300 + BRIDGE_LEVEL]);
    expect(profile.some(([y]) => y === 300)).toBe(false);
    for (let i = 1; i < profile.length; i++) expect(Math.abs(profile[i]![1] - profile[i - 1]![1])).toBeLessThan(BRIDGE_HEIGHT);
  });

  it("is an ordinary road when it crosses nothing, and joins the map at its ends as any road does", () => {
    const plain = addBridgePath(street(), [snap(100, 100), snap(700, 100)], { kind: "side" });
    const same = addRoadPath(street(), [snap(100, 100), snap(700, 100)], { kind: "side" });
    if ("error" in plain || "error" in same) throw new Error("no road");
    expect(plain.doc).toEqual(same.doc);
    // A bridge that starts on the street's end point shares that point, on the ground.
    const fromEnd = addBridgePath(bridged(), [snap(100, 300), snap(100, 100)], { kind: "side" });
    if ("error" in fromEnd) throw new Error(fromEnd.error);
    const shared = fromEnd.doc.nodes.filter((n) => n.x === 100 && n.y === 300);
    expect(shared).toHaveLength(1);
    expect(shared[0]!.elevation).toBeUndefined();
  });

  it("rises over each road it crosses, and comes down between two that are far apart", () => {
    let doc = street();
    const second = addRoadPath(doc, [snap(100, 500), snap(700, 500)], { kind: "main" });
    if ("error" in second) throw new Error(second.error);
    doc = second.doc;
    // From far above the first street to far below the second: 600 long, crossings at 150 and 350.
    const made = addBridgePath({ ...doc, size: { width: 800, height: 800 } }, [snap(400, 150), snap(400, 750)], { kind: "main" });
    if ("error" in made) throw new Error(made.error);
    const profile = heightAtY(made.doc);
    const at = (y: number): number => profile.find(([py]) => py === y)?.[1] ?? -1;
    for (const street of [300, 500]) {
      expect(at(street - BRIDGE_LEVEL)).toBe(BRIDGE_HEIGHT);
      expect(at(street + BRIDGE_LEVEL)).toBe(BRIDGE_HEIGHT);
    }
    // Between them, 100 from each, it is lower than on the decks.
    expect(Math.min(...profile.filter(([y]) => y > 300 + BRIDGE_LEVEL && y < 500 - BRIDGE_LEVEL).map(([, h]) => h))).toBeLessThan(BRIDGE_HEIGHT);
  });

  it("refuses a width that is not a number above 0, and ignores a doubled point", () => {
    expect(addBridgePath(street(), [snap(400, 60), snap(400, 540)], { kind: "main", width: 0 })).toEqual({ error: "bad-number" });
    const doubled = addBridgePath(street(), [snap(400, 60), snap(400, 60), snap(400, 540)], { kind: "main" });
    if ("error" in doubled) throw new Error(doubled.error);
    expect(doubled.notes.map((n) => n.code)).toEqual(["doubled-point"]);
    expect(heightAtY(doubled.doc)).toEqual(heightAtY(bridged()));
  });
});

describe("a bridge and the checks", () => {
  it("counts as passing over only when one piece is a deck and the other is on the ground", () => {
    const deck = { from: { elevation: BRIDGE_CLEAR }, to: { elevation: BRIDGE_HEIGHT } };
    const ground = { from: {}, to: { elevation: 0 } };
    const ramp = { from: { elevation: 2 }, to: { elevation: BRIDGE_HEIGHT } };
    expect(passesOver(deck, ground)).toBe(true);
    expect(passesOver(ground, deck)).toBe(true);
    expect(passesOver(ramp, ground)).toBe(false);
    expect(passesOver(deck, deck)).toBe(false);
    expect(passesOver(ground, ground)).toBe(false);
  });

  it("is not reported as roads that cross, while a plain crossing still is", () => {
    const codes = (doc: Document): string[] => runCheck(doc, () => new Engine()).map((p) => p.code);
    expect(codes(bridged())).not.toContain("crossing");
    // The same two roads on the ground, crossing without a shared point: a fault.
    const flat = { ...bridged(), nodes: bridged().nodes.map(({ elevation: _e, ...n }) => n) };
    expect(codes(flat)).toContain("crossing");
  });

  it("is left alone by the joining of crossings", () => {
    const doc = bridged();
    expect(joinCrossings(doc)).toBe(doc);
    const flat = { ...doc, nodes: doc.nodes.map(({ elevation: _e, ...n }) => n) };
    expect(joinCrossings(flat)).not.toBe(flat);
  });

  it("is kept in the map file, read by the kit, and routed over without a turn onto the street", () => {
    const text = documentToText(bridged());
    const engine = new Engine();
    expect("errors" in engine.loadMap(text)).toBe(false);
    engine.feedPosition({ x: 400, y: 60, headingDegrees: 90 }, 0);
    const over = engine.setDestination({ point: { x: 400, y: 540 } });
    if (!("parts" in over)) throw new Error("no way over the bridge");
    expect(over.lengthWorldUnits).toBeCloseTo(480, 6);
    // From the bridge there is no way onto the street below: they do not meet.
    expect(engine.setDestination({ point: { x: 700, y: 300 } })).not.toHaveProperty("parts");
  });
});

describe("the Road tool drawing a bridge", () => {
  const road = (doc: Document): ToolState => step(createToolState(doc), { type: "choose", choice: { tool: "road" } }).state;
  const draw = (state: ToolState): ToolState => {
    let s = step(state, { type: "pointerDown", point: { x: 400, y: 60 } }).state;
    s = step(s, { type: "pointerDown", point: { x: 400, y: 540 } }).state;
    return step(s, { type: "key", key: "Enter" }).state;
  };

  it("joins the street by default, and passes over it with the choice on", () => {
    const joined = draw(road(street()));
    expect(joined.doc.nodes.some((n) => n.x === 400 && n.y === 300 && n.elevation === undefined)).toBe(true);
    expect(joined.doc.nodes.every((n) => n.elevation === undefined)).toBe(true);
    const over = draw(step(road(street()), { type: "choose", choice: { roadBridge: true } }).state);
    expect(over.roadBridge).toBe(true);
    expect(heightAtY(over.doc).some(([, h]) => h === BRIDGE_HEIGHT)).toBe(true);
    expect(over.doc.roads.length).toBeGreaterThan(joined.doc.roads.length);
  });

  it("has its text", () => {
    expect((pageText as Record<string, string>).roadOver).toBe("Bridge (passes over the roads it crosses)");
  });
});
