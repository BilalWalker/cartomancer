// The height of a point of a road: the model command, the map file, and
// the field of the Details panel.

import { describe, expect, it } from "vitest";
import { Engine } from "@kit/index.js";

import { nodeHeightOf, setNodeHeight } from "../src/model/node-height.js";
import { documentToText } from "../src/model/serialize.js";
import type { Document, ItemRef } from "../src/model/types.js";
import { mountNodeDetails } from "../src/ui/node-details.js";
import { nodeErrors, pageText, selectionText, status } from "../src/voice.js";
import { FakeBox, FakeField, FakeNote } from "./fake-dom.js";
import { emptyDocument } from "./generators.js";

function bridge(): Document {
  return {
    ...emptyDocument(),
    size: { width: 800, height: 600 },
    nodes: [
      { id: "a", x: 100, y: 300 },
      { id: "b", x: 400, y: 300 },
      { id: "c", x: 700, y: 300 },
    ],
    roads: [
      { id: "r1", fromNodeId: "a", toNodeId: "b", width: 12, kind: "main" },
      { id: "r2", fromNodeId: "b", toNodeId: "c", width: 12, kind: "main" },
    ],
  };
}

describe("the height of a point in the model", () => {
  it("raises one point and leaves the others and the roads", () => {
    const doc = bridge();
    const raised = setNodeHeight(doc, "b", 14).doc;
    expect(raised.nodes).toEqual([doc.nodes[0], { id: "b", x: 400, y: 300, elevation: 14 }, doc.nodes[2]]);
    expect(raised.roads).toBe(doc.roads);
    expect(nodeHeightOf(raised, "b")).toBe(14);
    expect(nodeHeightOf(raised, "a")).toBe(0);
    expect(nodeHeightOf(doc, "b")).toBe(0);
  });

  it("puts a point back on the ground without leaving the field behind", () => {
    const doc = bridge();
    const flat = setNodeHeight(setNodeHeight(doc, "b", 14).doc, "b", 0).doc;
    expect(flat.nodes).toEqual(doc.nodes);
    expect(flat.nodes.some((n) => "elevation" in n)).toBe(false);
  });

  it("gives the same Document for the height it has and an unknown point, and refuses what is not a height", () => {
    const doc = bridge();
    const raised = setNodeHeight(doc, "b", 14).doc;
    expect(setNodeHeight(raised, "b", 14).doc).toBe(raised);
    expect(setNodeHeight(doc, "b", 0).doc).toBe(doc);
    expect(setNodeHeight(doc, "nope", 5).doc).toBe(doc);
    for (const bad of [-1, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(setNodeHeight(doc, "b", bad)).toEqual({ doc, error: "bad-height" });
    }
  });

  it("is kept in the map file, read by the kit and named in the selection text", () => {
    const doc = setNodeHeight(bridge(), "b", 14).doc;
    const text = documentToText(doc);
    expect(JSON.parse(text).nodes.map((n: { elevation?: number }) => n.elevation)).toEqual([undefined, 14, undefined]);
    expect("errors" in new Engine().loadMap(text)).toBe(false);
    expect(selectionText(doc, { type: "node", id: "b" })).toContain("14 above the ground");
    expect(selectionText(doc, { type: "node", id: "a" })).not.toContain("above the ground");
  });
});

describe("the point part of the Details panel", () => {
  function mount(doc: Document) {
    let current = doc;
    const commits: Document[] = [];
    const form = new FakeBox();
    const height = new FakeField();
    const error = new FakeNote();
    const statusLine = new FakeNote();
    const details = mountNodeDetails({
      form,
      heightField: height,
      errorLine: error,
      statusLine,
      getDocument: () => current,
      commit: (d) => {
        current = d;
        commits.push(d);
      },
    });
    const select = (ref: ItemRef | null): void => details.show(current, ref);
    const type = (text: string): void => {
      height.value = text;
      height.fire("change");
    };
    return { form, height, error, statusLine, commits, select, type, doc: () => current };
  }

  it("shows the field for a point only, with its height", () => {
    const m = mount(setNodeHeight(bridge(), "b", 14).doc);
    expect(m.form.hidden).toBe(true);
    m.select({ type: "road", id: "r1" });
    expect(m.form.hidden).toBe(true);
    m.select({ type: "node", id: "b" });
    expect([m.form.hidden, m.height.value]).toEqual([false, "14"]);
    m.select({ type: "node", id: "a" });
    expect(m.height.value).toBe("0");
    m.select(null);
    expect(m.form.hidden).toBe(true);
  });

  it("raises the point and puts it back as History steps, and makes none for the same height", () => {
    const m = mount(bridge());
    m.select({ type: "node", id: "b" });
    m.type("9.5");
    expect(m.commits).toHaveLength(1);
    expect(nodeHeightOf(m.doc(), "b")).toBe(9.5);
    expect(m.statusLine.textContent).toBe(status.pointRaised);
    m.type("9.5");
    expect(m.commits).toHaveLength(1);
    m.type("0");
    expect(m.commits).toHaveLength(2);
    expect(m.doc().nodes).toEqual(bridge().nodes);
    expect(m.statusLine.textContent).toBe(status.pointOnGround);
  });

  it("says what is wrong with a bad number, puts the old value back and keeps the Document", () => {
    const m = mount(setNodeHeight(bridge(), "b", 14).doc);
    m.select({ type: "node", id: "b" });
    for (const bad of ["-3", "", "high"]) {
      m.type(bad);
      expect(m.commits).toHaveLength(0);
      expect([m.error.hidden, m.error.textContent]).toEqual([false, nodeErrors["bad-height"]]);
      expect(m.height.attributes["aria-invalid"]).toBe("true");
      expect(m.height.value).toBe("14");
    }
    m.type("20");
    expect(m.error.hidden).toBe(true);
    expect(m.height.attributes["aria-invalid"]).toBe("false");
    // Another point forgets the error about the earlier one.
    m.type("-1");
    m.select({ type: "node", id: "a" });
    expect(m.error.hidden).toBe(true);
  });

  it("has its texts", () => {
    const table = pageText as Record<string, string>;
    expect(table.nodeHeight).toBe("Height of the road at this point");
    expect(table.nodeHeightNote).toContain("0 is the ground.");
    expect(table.nodeDetails).toBe("Point");
  });
});
