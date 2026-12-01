import { describe, expect, it } from "vitest";
import { Engine } from "@kit/index.js";
import { runCheck, severityOf } from "../src/model/check.js";
import type { Document, ProblemCode } from "../src/model/types.js";
import { emptyDocument } from "./generators.js";

const make = () => new Engine();

function docWith(parts: Partial<Document>): Document {
  return { ...emptyDocument(), ...parts };
}

/** Two joined nodes, 100 apart, and a road between them. */
const line = {
  nodes: [
    { id: "n1", x: 100, y: 100 },
    { id: "n2", x: 200, y: 100 },
  ],
  roads: [{ id: "r1", fromNodeId: "n1", toNodeId: "n2", width: 8, kind: "side" as const }],
};

const place = (id: string, name: string, x: number, y: number) => ({ id, name, category: "shop", x, y });

function codes(doc: Document): ProblemCode[] {
  return runCheck(doc, make).map((p) => p.code);
}

describe("runCheck: one Document for each Problem code", () => {
  it("finds nothing wrong with a small good map", () => {
    const doc = docWith({ ...line, places: [place("p1", "Bank", 100, 100), place("p2", "Shop", 200, 100)] });
    expect(runCheck(doc, make)).toEqual([]);
  });

  it("kit-error: a road that names a missing node", () => {
    const doc = docWith({ ...line, roads: [{ ...line.roads[0]!, toNodeId: "nowhere" }] });
    const found = runCheck(doc, make);
    expect(found[0]?.code).toBe("kit-error");
    expect(String(found[0]?.params["message"]).length).toBeGreaterThan(0);
  });

  it("blocked-road: a road through a wall, with the kit's message", () => {
    const doc = docWith({
      ...line,
      blockedAreas: [
        {
          id: "a1",
          kind: "wall",
          polygon: [
            { x: 140, y: 50 },
            { x: 160, y: 50 },
            { x: 160, y: 150 },
            { x: 140, y: 150 },
          ],
        },
      ],
    });
    const found = runCheck(doc, make).filter((p) => p.code === "blocked-road");
    expect(found).toHaveLength(1);
    expect(found[0]?.item).toEqual({ type: "road", id: "r1" });
    expect(found[0]?.at).toEqual({ x: 150, y: 100 });
    expect(String(found[0]?.params["message"])).toContain("r1");
  });

  it("cut-off-place: a place in a separate part names both places", () => {
    const doc = docWith({
      nodes: [...line.nodes, { id: "n3", x: 600, y: 500 }, { id: "n4", x: 700, y: 500 }],
      roads: [...line.roads, { id: "r2", fromNodeId: "n3", toNodeId: "n4", width: 8, kind: "side" }],
      places: [place("p1", "Bank", 100, 100), place("p2", "Far Shop", 700, 500)],
    });
    const found = runCheck(doc, make).filter((p) => p.code === "cut-off-place");
    expect(found).toHaveLength(1);
    expect(found[0]?.item).toEqual({ type: "place", id: "p2" });
    expect(found[0]?.params["fromName"]).toBe("Bank");
    expect(found[0]?.params["toName"]).toBe("Far Shop");
  });

  it("cut-off-place: a one-way road that points the wrong way", () => {
    const doc = docWith({
      ...line,
      roads: [{ ...line.roads[0]!, oneWay: true }],
      places: [place("p1", "End", 200, 100), place("p2", "Start", 100, 100)],
    });
    expect(codes(doc)).toContain("cut-off-place");
  });

  it("far-place: a place more than 20 units from any road", () => {
    const doc = docWith({ ...line, places: [place("p1", "Bank", 100, 100), place("p2", "Lost", 150, 160)] });
    const found = runCheck(doc, make).filter((p) => p.code === "far-place");
    expect(found.map((p) => p.item?.id)).toEqual(["p2"]);
    expect(found[0]?.params["distance"]).toBe(60);
  });

  it("no-road: places but no road, listed once", () => {
    const doc = docWith({ places: [place("p1", "Bank", 100, 100), place("p2", "Shop", 300, 300)] });
    const found = codes(doc);
    expect(found.filter((c) => c === "no-road")).toHaveLength(1);
    expect(found).not.toContain("cut-off-place");
    expect(found).not.toContain("far-place");
  });

  it("loose-node: a node no road uses", () => {
    const doc = docWith({ ...line, nodes: [...line.nodes, { id: "n9", x: 400, y: 400 }] });
    const found = runCheck(doc, make);
    expect(found.map((p) => [p.code, p.item?.id])).toEqual([["loose-node", "n9"]]);
  });

  it("crossing: two roads that cross without a shared node", () => {
    const doc = docWith({
      nodes: [
        { id: "n1", x: 100, y: 100 },
        { id: "n2", x: 300, y: 300 },
        { id: "n3", x: 300, y: 100 },
        { id: "n4", x: 100, y: 300 },
      ],
      roads: [
        { id: "r2", fromNodeId: "n3", toNodeId: "n4", width: 8, kind: "side" },
        { id: "r1", fromNodeId: "n1", toNodeId: "n2", width: 8, kind: "side" },
      ],
    });
    const found = runCheck(doc, make);
    expect(found).toHaveLength(1);
    expect(found[0]?.code).toBe("crossing");
    expect(found[0]?.item).toEqual({ type: "road", id: "r1" });
    expect(found[0]?.params["otherRoadId"]).toBe("r2");
    expect(found[0]?.at).toEqual({ x: 200, y: 200 });
  });

  it("crossing: roads that meet at a shared node are not a crossing", () => {
    const doc = docWith({
      nodes: [...line.nodes, { id: "n3", x: 200, y: 200 }],
      roads: [...line.roads, { id: "r2", fromNodeId: "n2", toNodeId: "n3", width: 8, kind: "side" }],
    });
    expect(codes(doc)).toEqual([]);
  });

  it("same-name: two places with the same trimmed name", () => {
    const doc = docWith({ ...line, places: [place("p1", "Bank", 100, 100), place("p2", " Bank ", 200, 100)] });
    const found = runCheck(doc, make).filter((p) => p.code === "same-name");
    expect(found.map((p) => p.item?.id)).toEqual(["p1", "p2"]);
  });
});

describe("runCheck: order and repeatability", () => {
  const doc = docWith({
    nodes: [
      { id: "n1", x: 100, y: 100 },
      { id: "n2", x: 300, y: 300 },
      { id: "n3", x: 300, y: 100 },
      { id: "n4", x: 100, y: 300 },
      { id: "n9", x: 700, y: 500 },
    ],
    roads: [
      { id: "r1", fromNodeId: "n1", toNodeId: "n2", width: 8, kind: "side" },
      { id: "r2", fromNodeId: "n3", toNodeId: "n4", width: 8, kind: "side" },
    ],
    places: [place("p3", "Twin", 100, 100), place("p1", "Twin", 700, 700)],
  });

  it("orders by severity, then code, then id", () => {
    const found = runCheck(doc, make);
    const keys = found.map((p) => [severityOf(p.code), p.code, p.item?.id ?? ""] as const);
    const sorted = [...keys].sort((a, b) => a[0] - b[0] || (a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : 0) || (a[2] < b[2] ? -1 : a[2] > b[2] ? 1 : 0));
    expect(keys).toEqual(sorted);
    expect(found.map((p) => [p.code, p.item?.id])).toEqual([
      ["far-place", "p1"],
      ["crossing", "r1"],
      ["loose-node", "n9"],
      ["same-name", "p1"],
      ["same-name", "p3"],
    ]);
  });

  it("gives the same list for the same Document and for reordered lists", () => {
    const first = runCheck(doc, make);
    expect(runCheck(doc, make)).toEqual(first);
    const shuffled = { ...doc, roads: [...doc.roads].reverse(), nodes: [...doc.nodes].reverse() };
    expect(runCheck(shuffled, make).map((p) => [p.code, p.item?.id])).toEqual(first.map((p) => [p.code, p.item?.id]));
  });

  it("puts a kit error before every other Problem", () => {
    const bad = docWith({ ...doc, roads: [{ id: "r1", fromNodeId: "n1", toNodeId: "nowhere", width: 8, kind: "side" }] });
    const found = runCheck(bad, make);
    expect(found[0]?.code).toBe("kit-error");
    expect(found.length).toBeGreaterThan(1);
  });
});
