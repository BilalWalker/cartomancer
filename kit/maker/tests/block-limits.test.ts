import { describe, expect, it } from "vitest";
import { Engine } from "@kit/index.js";

import {
  MAX_BLOCK_ROTATION,
  MAX_BLOCK_SIZE,
  addBlock,
  setBlockDepth,
  setBlockHeight,
  setBlockRotation,
  setBlockWidth,
} from "../src/model/props.js";
import { documentToText, textToDocument } from "../src/model/serialize.js";
import { TrySession } from "../src/model/try-session.js";
import type { Document } from "../src/model/types.js";
import { importErrors, propErrors } from "../src/voice.js";
import { emptyDocument } from "./generators.js";

// A block a billion units wide, or turned by 1e308 degrees, is a slip of
// the keyboard or a broken file. Typed, it is refused and the old value
// stays. In a file, a block too large stops the file from opening, and a
// turn beyond a full circle is read as the same turn within one circle.

function withBlock(): Document {
  const r = addBlock(emptyDocument(), "house", { x: 100, y: 100 });
  if ("error" in r) throw new Error(r.error);
  return r.doc;
}

function fileWithBlock(change: Record<string, number>): string {
  return JSON.stringify({
    formatVersion: 1,
    nodes: [
      { id: "n1", x: 100, y: 100 },
      { id: "n2", x: 400, y: 100 },
    ],
    roads: [{ id: "r1", fromNodeId: "n1", toNodeId: "n2", width: 12, kind: "main" }],
    places: [{ id: "p1", name: "Home", category: "home", x: 110, y: 110 }],
    blockedAreas: [],
    props: [{ id: "x1", kind: "building", x: 200, y: 200, width: 40, height: 30, rotationDegrees: 0, blockHeight: 10, ...change }],
    style: { colors: {}, lineStyles: {} },
  });
}

describe("typing a size, a height or a turn for a block", () => {
  it("refuses a width or depth above the largest size", () => {
    const doc = withBlock();
    for (const huge of [MAX_BLOCK_SIZE + 1, 1e9, 1e300]) {
      expect(setBlockWidth(doc, "x1", huge)).toEqual({ doc, error: "bad-size" });
      expect(setBlockDepth(doc, "x1", huge)).toEqual({ doc, error: "bad-size" });
    }
  });

  it("refuses a height above the largest size", () => {
    const doc = withBlock();
    for (const huge of [MAX_BLOCK_SIZE + 1, 1e9, 1e300]) {
      expect(setBlockHeight(doc, "x1", huge)).toEqual({ doc, error: "bad-block-height" });
    }
  });

  it("refuses a turn beyond a full circle either way", () => {
    const doc = withBlock();
    for (const far of [MAX_BLOCK_ROTATION + 1, -MAX_BLOCK_ROTATION - 1, 1e308, -1e308]) {
      expect(setBlockRotation(doc, "x1", far)).toEqual({ doc, error: "bad-rotation" });
    }
  });

  it("takes the largest size and a full circle either way", () => {
    let doc = withBlock();
    doc = setBlockWidth(doc, "x1", MAX_BLOCK_SIZE).doc;
    doc = setBlockDepth(doc, "x1", MAX_BLOCK_SIZE).doc;
    doc = setBlockHeight(doc, "x1", MAX_BLOCK_SIZE).doc;
    doc = setBlockRotation(doc, "x1", -MAX_BLOCK_ROTATION).doc;
    expect(doc.props[0]).toMatchObject({
      width: MAX_BLOCK_SIZE,
      height: MAX_BLOCK_SIZE,
      blockHeight: MAX_BLOCK_SIZE,
      rotationDegrees: -MAX_BLOCK_ROTATION,
    });
    expect(setBlockRotation(doc, "x1", MAX_BLOCK_ROTATION).doc.props[0]?.rotationDegrees).toBe(MAX_BLOCK_ROTATION);
  });

  it("says the limits in the sentences", () => {
    expect(propErrors["bad-size"]).toContain(String(MAX_BLOCK_SIZE));
    expect(propErrors["bad-block-height"]).toContain(String(MAX_BLOCK_SIZE));
    expect(propErrors["bad-rotation"]).toContain(String(MAX_BLOCK_ROTATION));
  });
});

describe("opening a file with a block out of all proportion", () => {
  for (const [what, change] of [
    ["width", { width: 1e9 }],
    ["depth", { height: MAX_BLOCK_SIZE + 1 }],
    ["height", { blockHeight: 1e12 }],
  ] as Array<[string, Record<string, number>]>) {
    it(`refuses a block with a ${what} above the largest size, in plain words`, () => {
      const result = textToDocument(fileWithBlock(change), new Engine());
      expect(result).toEqual({ error: importErrors.tooBig, errors: [importErrors.tooBig] });
    });
  }

  it("reads a turn beyond a full circle as the same turn within one", () => {
    for (const [turn, read] of [
      [450, 90],
      [-450, -90],
      [720, 0],
      [360, 360],
      [-45, -45],
    ] as Array<[number, number]>) {
      const result = textToDocument(fileWithBlock({ rotationDegrees: turn }), new Engine());
      if ("error" in result) throw new Error(result.error);
      expect(result.doc.props[0]?.rotationDegrees, String(turn)).toBe(read);
    }
    const result = textToDocument(fileWithBlock({ rotationDegrees: 1e308 }), new Engine());
    if ("error" in result) throw new Error(result.error);
    expect(Math.abs(result.doc.props[0]!.rotationDegrees)).toBeLessThan(360);
  });

  it("gives Try it a map it takes", () => {
    const result = textToDocument(fileWithBlock({ rotationDegrees: 1e308, width: MAX_BLOCK_SIZE }), new Engine());
    if ("error" in result) throw new Error(result.error);
    const session = new TrySession(new Engine());
    expect(session.load(documentToText(result.doc))).toEqual({ ok: true, notes: [] });
  });
});
