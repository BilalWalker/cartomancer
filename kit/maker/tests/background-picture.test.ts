// The background picture to trace over: its name from a file name, a scale
// that fits it in the work area, its checks, and a Document that keeps it
// through the map file and the kit.

import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { Engine } from "@kit/index.js";
import {
  checkPicture,
  DEFAULT_PICTURE_REF,
  fitPictureScale,
  MAX_PICTURE_REF_LENGTH,
  pictureRefFor,
  pictureWidthOnMap,
  removeBackgroundPicture,
  scaleForWidth,
  setBackgroundPicture,
} from "../src/model/background-picture.js";
import { documentToText, textToDocument } from "../src/model/serialize.js";
import { emptyDocument, smallDocument } from "./generators.js";

describe("pictureRefFor", () => {
  it("keeps a plain file name and drops the folders", () => {
    expect(pictureRefFor("floor-plan_2.png")).toBe("floor-plan_2.png");
    expect(pictureRefFor("C:\\Users\\me\\plans\\ground.jpg")).toBe("ground.jpg");
    expect(pictureRefFor("/home/me/sketch.webp")).toBe("sketch.webp");
  });

  it("makes other characters dashes and gives a default for a name with nothing usable", () => {
    expect(pictureRefFor("my plan (final).png")).toBe("my-plan-final-.png");
    expect(pictureRefFor("...")).toBe(DEFAULT_PICTURE_REF);
    expect(pictureRefFor("")).toBe(DEFAULT_PICTURE_REF);
    expect(pictureRefFor("日本.png")).toBe("png");
  });

  it("gives a short, safe, non-empty name for any file name", () => {
    fc.assert(
      fc.property(fc.string({ maxLength: 300 }), (name) => {
        const ref = pictureRefFor(name);
        expect(ref.length).toBeGreaterThan(0);
        expect(ref.length).toBeLessThanOrEqual(MAX_PICTURE_REF_LENGTH);
        expect(ref).toMatch(/^[A-Za-z0-9][A-Za-z0-9._-]*$/);
      }),
      { numRuns: 300 },
    );
  });
});

describe("fitPictureScale and the width on the map", () => {
  const area = { width: 800, height: 600 };

  it("fits a wide and a tall picture whole inside the work area", () => {
    expect(pictureWidthOnMap(1200, fitPictureScale(1200, 900, area)!)).toBe(800);
    expect(fitPictureScale(1600, 600, area)).toBe(0.5);
    expect(fitPictureScale(400, 1200, area)).toBe(0.5);
    expect(fitPictureScale(200, 150, area)).toBe(4);
  });

  it("gives nothing for a picture or an area without a size", () => {
    expect(fitPictureScale(0, 100, area)).toBeUndefined();
    expect(fitPictureScale(100, Number.NaN, area)).toBeUndefined();
    expect(fitPictureScale(100, 100, { width: 0, height: 600 })).toBeUndefined();
  });

  it("fits a picture exactly: as wide or as high as the work area, never past it", () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 20_000 }), fc.integer({ min: 1, max: 20_000 }), (w, h) => {
        const scale = fitPictureScale(w, h, area)!;
        expect(scale).toBeGreaterThan(0);
        expect(w * scale).toBeLessThanOrEqual(area.width + 1e-9);
        expect(h * scale).toBeLessThanOrEqual(area.height + 1e-9);
        expect(Math.max(w * scale - area.width, h * scale - area.height)).toBeGreaterThan(-1e-9);
      }),
      { numRuns: 300 },
    );
  });

  it("turns a width on the map into a scale and back", () => {
    expect(scaleForWidth(1000, 500)).toBe(0.5);
    expect(pictureWidthOnMap(1000, 0.5)).toBe(500);
    expect(scaleForWidth(1000, 0)).toBeUndefined();
    expect(scaleForWidth(0, 500)).toBeUndefined();
    expect(scaleForWidth(1000, -3)).toBeUndefined();
  });
});

describe("checkPicture", () => {
  it("accepts a picture the kit can draw", () => {
    expect(checkPicture({ ref: "plan.png", scale: 0.5, opacity: 0 })).toEqual({ ref: "plan.png", scale: 0.5, opacity: 0 });
    expect(checkPicture({ ref: "plan.png", scale: 2, opacity: 1 })).toEqual({ ref: "plan.png", scale: 2, opacity: 1 });
  });

  it("names the first field that is not usable", () => {
    expect(checkPicture({ ref: " ", scale: 1, opacity: 0.5 })).toEqual({ error: "picture-name" });
    for (const scale of [0, -1, Number.NaN, Infinity]) {
      expect(checkPicture({ ref: "a.png", scale, opacity: 0.5 })).toEqual({ error: "picture-scale" });
    }
    for (const opacity of [-0.1, 1.1, Number.NaN]) {
      expect(checkPicture({ ref: "a.png", scale: 1, opacity })).toEqual({ error: "picture-opacity" });
    }
  });
});

describe("setBackgroundPicture and removeBackgroundPicture", () => {
  it("sets, changes and removes the picture, keeping the rest of the Document", () => {
    const doc = emptyDocument();
    const set = setBackgroundPicture(doc, { ref: "plan.png", scale: 0.5, opacity: 0.5 });
    expect(set.error).toBeUndefined();
    expect(set.doc.backgroundPicture).toEqual({ ref: "plan.png", scale: 0.5, opacity: 0.5 });
    expect(set.doc.roads).toBe(doc.roads);
    const faded = setBackgroundPicture(set.doc, { ref: "plan.png", scale: 0.5, opacity: 0.2 });
    expect(faded.doc.backgroundPicture?.opacity).toBe(0.2);
    const removed = removeBackgroundPicture(faded.doc);
    expect(removed.backgroundPicture).toBeUndefined();
    expect("backgroundPicture" in removed).toBe(false);
    expect(removeBackgroundPicture(removed)).toBe(removed);
  });

  it("gives back the same Document for the same picture, and for a picture that is not usable", () => {
    const set = setBackgroundPicture(emptyDocument(), { ref: "plan.png", scale: 0.5, opacity: 0.5 }).doc;
    expect(setBackgroundPicture(set, { ref: "plan.png", scale: 0.5, opacity: 0.5 }).doc).toBe(set);
    const bad = setBackgroundPicture(set, { ref: "plan.png", scale: 0, opacity: 0.5 });
    expect(bad.doc).toBe(set);
    expect(bad.error).toBe("picture-scale");
  });

  it("keeps the picture through the map file, and the kit loads it", () => {
    fc.assert(
      fc.property(
        smallDocument,
        fc.double({ min: 0.01, max: 50, noNaN: true }),
        fc.double({ min: 0, max: 1, noNaN: true }),
        (doc, scale, opacity) => {
          const withPicture = setBackgroundPicture(doc, { ref: "plan.png", scale, opacity }).doc;
          const text = documentToText(withPicture);
          const back = textToDocument(text, new Engine());
          expect("doc" in back && back.doc.backgroundPicture).toEqual({ ref: "plan.png", scale, opacity });
          const loaded = new Engine().loadMap(text);
          expect("map" in loaded && loaded.map.backgroundPicture).toEqual({ ref: "plan.png", scale, opacity });
        },
      ),
      { numRuns: 60 },
    );
  });
});
