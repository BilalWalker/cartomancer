import { describe, expect, it } from "vitest";
import { Engine } from "@kit/index.js";
import { generateDocument } from "../src/model/generate";
import { documentToText, textToDocument } from "../src/model/serialize";

describe("generateDocument", () => {
  it("makes exactly 5,000 roads that the Engine loads", () => {
    const doc = generateDocument(5000, 1);
    expect(doc.roads).toHaveLength(5000);
    expect(new Set(doc.roads.map((r) => r.id)).size).toBe(5000);
    const engine = new Engine();
    const result = engine.loadMap(documentToText(doc));
    expect("errors" in result).toBe(false);
    expect(engine.getMap()!.roads).toHaveLength(5000);
    const back = textToDocument(documentToText(doc), new Engine());
    expect("doc" in back && back.doc.roads.length).toBe(5000);
  });

  it("gives the same map for the same seed and another for another seed", () => {
    expect(generateDocument(200, 7)).toEqual(generateDocument(200, 7));
    expect(generateDocument(200, 7)).not.toEqual(generateDocument(200, 8));
  });

  it("makes small maps of any size, and refuses a count that is not a whole number", () => {
    expect(generateDocument(1, 1).roads).toHaveLength(1);
    expect(generateDocument(37, 1).roads).toHaveLength(37);
    expect(() => generateDocument(0, 1)).toThrow();
  });
});
