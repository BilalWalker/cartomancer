import { describe, expect, it } from "vitest";
import { Engine } from "@kit/index.js";

import { emptyDocument } from "./generators.js";
import { PLACE_ICON_CHOICES, addPlace, setPlaceColor, setPlaceIcon } from "../src/model/places.js";
import { documentToText, textToDocument } from "../src/model/serialize.js";
import type { Document } from "../src/model/types.js";
import { DEFAULT_MARKER_COLOUR, mountPlaceDetails } from "../src/ui/place-details.js";
import { pageText, placeIconNames, status } from "../src/voice.js";

class Field {
  value = "";
  hidden = false;
  textContent: string | null = "";
  readonly listeners = new Map<string, (() => void)[]>();
  setAttribute(): void {}
  addEventListener(type: string, listener: (event: never) => void): void {
    this.listeners.set(type, [...(this.listeners.get(type) ?? []), listener as () => void]);
  }
  fire(type: string): void {
    for (const listener of this.listeners.get(type) ?? []) listener();
  }
}

function withCafe(): Document {
  return addPlace(emptyDocument(), { x: 100, y: 100 }, "Cafe", "food").doc;
}

function rig(start: Document) {
  const fields = { form: new Field(), name: new Field(), category: new Field(), icon: new Field(), color: new Field(), del: new Field(), error: new Field() };
  const statusLine = { textContent: "" as string | null };
  const steps: Document[] = [];
  let shown = start;
  const details = mountPlaceDetails({
    form: fields.form as never,
    nameField: fields.name as never,
    categoryField: fields.category as never,
    iconField: fields.icon as never,
    colorField: fields.color as never,
    deleteButton: fields.del as never,
    errorLine: fields.error as never,
    statusLine,
    getDocument: () => shown,
    commit: (doc) => {
      steps.push(doc);
      shown = doc;
    },
  });
  return { ...fields, statusLine, steps, details, doc: () => shown };
}

describe("the look of a place marker, in the model", () => {
  it("sets a kit icon, takes it away with the empty choice, and ignores any other name", () => {
    const doc = withCafe();
    const id = doc.places[0]!.id;
    const withIcon = setPlaceIcon(doc, id, "food").doc;
    expect(withIcon.places[0]!.icon).toBe("food");
    expect(setPlaceIcon(withIcon, id, "food").doc).toBe(withIcon);
    expect(setPlaceIcon(withIcon, id, "rocket").doc).toBe(withIcon);
    const without = setPlaceIcon(withIcon, id, "").doc;
    expect(without.places[0]).not.toHaveProperty("icon");
    expect(setPlaceIcon(without, id, "").doc).toBe(without);
    expect(setPlaceIcon(doc, "nobody", "food").doc).toBe(doc);
    expect(PLACE_ICON_CHOICES).toEqual(["", "food", "shop", "park", "civic", "depot", "star"]);
  });

  it("sets a colour of six hex digits, in lower case, and ignores anything else", () => {
    const doc = withCafe();
    const id = doc.places[0]!.id;
    const red = setPlaceColor(doc, id, "#D9703A").doc;
    expect(red.places[0]!.color).toBe("#d9703a");
    expect(setPlaceColor(red, id, "#d9703a").doc).toBe(red);
    for (const bad of ["", "red", "#fff", "#d9703a80", "d9703a"]) expect(setPlaceColor(red, id, bad).doc, bad).toBe(red);
  });

  it("is written to the map file and read back", () => {
    const doc = withCafe();
    const id = doc.places[0]!.id;
    const looked = setPlaceColor(setPlaceIcon(doc, id, "food").doc, id, "#d9703a").doc;
    const text = documentToText(looked);
    expect(JSON.parse(text).places[0]).toMatchObject({ icon: "food", color: "#d9703a" });
    const back = textToDocument(text, new Engine());
    if ("error" in back) throw new Error(back.error);
    expect(back.doc.places[0]).toMatchObject({ icon: "food", color: "#d9703a" });
    expect(back.notes).toEqual([]);
  });
});

describe("the look of a place marker, in the Details panel", () => {
  it("shows the place's icon and colour, and the plain marker and the default colour without them", () => {
    const doc = withCafe();
    const id = doc.places[0]!.id;
    const t = rig(doc);
    t.details.show(doc, { type: "place", id });
    expect(t.icon.value).toBe("");
    expect(t.color.value).toBe(DEFAULT_MARKER_COLOUR);
    const looked = setPlaceColor(setPlaceIcon(doc, id, "park").doc, id, "#3b9457").doc;
    t.details.show(looked, { type: "place", id });
    expect(t.icon.value).toBe("park");
    expect(t.color.value).toBe("#3b9457");
  });

  it("makes one History step for an icon and one for a colour, and says so", () => {
    const doc = withCafe();
    const id = doc.places[0]!.id;
    const t = rig(doc);
    t.details.show(doc, { type: "place", id });
    t.icon.value = "food";
    t.icon.fire("change");
    expect(t.steps).toHaveLength(1);
    expect(t.doc().places[0]!.icon).toBe("food");
    expect(t.statusLine.textContent).toBe(status.placeIconChanged);
    t.color.value = "#d9703a";
    t.color.fire("change");
    expect(t.steps).toHaveLength(2);
    expect(t.doc().places[0]!.color).toBe("#d9703a");
    expect(t.statusLine.textContent).toBe(status.placeColorChanged);
  });

  it("makes no step for the same choice, and none with no place selected", () => {
    const doc = setPlaceIcon(withCafe(), withCafe().places[0]!.id, "food").doc;
    const id = doc.places[0]!.id;
    const t = rig(doc);
    t.icon.value = "shop";
    t.icon.fire("change");
    expect(t.steps).toHaveLength(0);
    t.details.show(doc, { type: "place", id });
    t.icon.value = "food";
    t.icon.fire("change");
    expect(t.steps).toHaveLength(0);
  });

  it("has a name for every icon choice in the page text", () => {
    expect(Object.keys(placeIconNames)).toEqual(["none", "food", "shop", "park", "civic", "depot", "star"]);
    for (const key of ["placeIcon", "placeColor", "iconNone", "iconFood", "iconShop", "iconPark", "iconCivic", "iconDepot", "iconStar"]) {
      expect((pageText as Record<string, string>)[key], key).toBeTruthy();
    }
  });
});
