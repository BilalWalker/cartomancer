import { describe, expect, it } from "vitest";
import { Engine } from "@kit/index.js";
import { documentToText } from "../src/model/serialize.js";
import { TrySession } from "../src/model/try-session.js";
import type { Document } from "../src/model/types.js";
import * as voice from "../src/voice.js";
import { emptyDocument } from "./generators.js";

/** Two places joined by one road, optionally a third place on a separate road. */
function lineDoc(opts: { separate?: boolean } = {}): Document {
  const doc = emptyDocument();
  doc.nodes = [
    { id: "n1", x: 0, y: 100 },
    { id: "n2", x: 200, y: 100 },
    { id: "n3", x: 0, y: 400 },
    { id: "n4", x: 200, y: 400 },
  ];
  doc.roads = [{ id: "r1", fromNodeId: "n1", toNodeId: "n2", width: 8, kind: "side" }];
  if (opts.separate === true) {
    doc.roads.push({ id: "r2", fromNodeId: "n3", toNodeId: "n4", width: 8, kind: "side" });
  }
  doc.places = [
    { id: "p1", name: "Gate", category: "shop", x: 10, y: 100 },
    { id: "p2", name: "Hall", category: "shop", x: 190, y: 100 },
  ];
  if (opts.separate === true) doc.places.push({ id: "p3", name: "Barn", category: "shop", x: 100, y: 400 });
  return doc;
}

function fresh() {
  const engine = new Engine();
  return { engine, session: new TrySession(engine) };
}

describe("TrySession", () => {
  it("first load: starts at the first Place and has no destination or route", () => {
    const { session } = fresh();
    expect(session.load(documentToText(lineDoc()))).toEqual({ ok: true, notes: [] });
    const s = session.snapshot();
    expect(s.start).toEqual({ placeId: "p1" });
    expect(s.destination).toBeUndefined();
    expect(s.route).toBeUndefined();
    expect(s.mapVersion).toBe(1);
  });

  it("default start is the middle of the first road when there are no Places, and none without roads", () => {
    const doc = lineDoc();
    doc.places = [];
    const a = fresh();
    a.session.load(documentToText(doc));
    expect(a.session.snapshot().start).toEqual({ point: { x: 100, y: 100 } });

    const b = fresh();
    b.session.load(documentToText(emptyDocument()));
    expect(b.session.snapshot().start).toBeUndefined();
    expect(b.session.setDestination({ point: { x: 1, y: 1 } })).toEqual({
      ok: false,
      message: voice.tryItDrawRoadFirst,
    });
  });

  it("finds a route from the start to a destination Place", () => {
    const { session } = fresh();
    session.load(documentToText(lineDoc()));
    expect(session.setDestination({ placeId: "p2" })).toEqual({ ok: true });
    const s = session.snapshot();
    expect(s.route).toBeDefined();
    expect(s.noWay).toBeUndefined();
    expect(s.guidanceSentence.length).toBeGreaterThan(0);
  });

  it.each([
    ["east", 100, 100, 300, 100],
    ["north", 100, 300, 100, 100],
    ["west", 300, 100, 100, 100],
    ["south", 100, 100, 100, 300],
  ])("first guidance line going %s is not a turn", (_name, ax, ay, bx, by) => {
    const doc = emptyDocument();
    doc.nodes = [
      { id: "n1", x: ax, y: ay },
      { id: "n2", x: bx, y: by },
    ];
    doc.roads = [{ id: "r1", fromNodeId: "n1", toNodeId: "n2", width: 8, kind: "side" }];
    doc.places = [
      { id: "p1", name: "Gate", category: "shop", x: ax, y: ay },
      { id: "p2", name: "Hall", category: "shop", x: bx, y: by },
    ];
    const { session } = fresh();
    session.load(documentToText(doc));
    expect(session.setDestination({ placeId: "p2" })).toEqual({ ok: true });
    const s = session.snapshot();
    expect(s.route).toBeDefined();
    expect(s.guidanceSentence).not.toMatch(/turn/i);
    expect(s.rerouteCount).toBe(0);
  });

  it("a changed map keeps the start and the destination and routes again", () => {
    const { session } = fresh();
    session.load(documentToText(lineDoc()));
    session.setStart({ placeId: "p2" });
    session.setDestination({ placeId: "p1" });
    const changed = lineDoc();
    changed.places[0] = { ...changed.places[0]!, x: 20 };
    expect(session.load(documentToText(changed))).toEqual({ ok: true, notes: [] });
    const s = session.snapshot();
    expect(s.start).toEqual({ placeId: "p2" });
    expect(s.destination).toEqual({ placeId: "p1" });
    expect(s.route).toBeDefined();
    expect(s.mapVersion).toBe(2);
  });

  it("a deleted destination Place clears the destination with a note", () => {
    const { session } = fresh();
    session.load(documentToText(lineDoc()));
    session.setDestination({ placeId: "p2" });
    const changed = lineDoc();
    changed.places = changed.places.filter((p) => p.id !== "p2");
    expect(session.load(documentToText(changed))).toEqual({
      ok: true,
      notes: [voice.tryNotes["destination-deleted"]],
    });
    const s = session.snapshot();
    expect(s.destination).toBeUndefined();
    expect(s.route).toBeUndefined();
  });

  it("a refused load keeps the old map and gives the Engine's message", () => {
    const { engine, session } = fresh();
    session.load(documentToText(lineDoc()));
    session.setDestination({ placeId: "p2" });
    const before = session.snapshot();
    const outcome = session.load("this is not a map");
    expect(outcome.ok).toBe(false);
    if (!outcome.ok) expect(outcome.message.length).toBeGreaterThan(0);
    expect(session.snapshot()).toEqual(before);
    expect(engine.getMap()?.places).toHaveLength(2);
  });

  it("gives no route when there is no way, with the Engine's message", () => {
    const { engine, session } = fresh();
    session.load(documentToText(lineDoc({ separate: true })));
    expect(session.setDestination({ placeId: "p3" })).toEqual({ ok: true });
    const s = session.snapshot();
    expect(s.route).toBeUndefined();
    expect(s.noWay).toBe(engine.getLastNoWayResult()?.message);
    expect(s.noWay).toBeTruthy();
  });

  it("refuses an unknown Place and a call before any load", () => {
    const { session } = fresh();
    expect(session.setStart({ placeId: "p1" })).toEqual({ ok: false, message: voice.tryItNoMap });
    session.load(documentToText(lineDoc()));
    expect(session.setStart({ placeId: "zz" })).toEqual({ ok: false, message: voice.tryItNoPlace("zz") });
  });
});
