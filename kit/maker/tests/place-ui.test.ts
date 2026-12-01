// The add-Place dialog and the Place part of the Details panel, with stub elements.

import { describe, expect, it } from "vitest";
import { addPlace } from "../src/model/places.js";
import type { Document, Pt } from "../src/model/types.js";
import { mountPlaceDetails } from "../src/ui/place-details.js";
import { mountPlaceDialog } from "../src/ui/place-dialog.js";
import { placeError, status } from "../src/voice.js";
import { emptyDocument } from "./generators.js";
import { FakeBox, FakeButton, FakeField, FakeNote } from "./fake-dom.js";

function dialogSetup() {
  const box = new FakeBox();
  const nameField = new FakeField();
  const categoryField = new FakeField();
  const errorLine = new FakeNote();
  const addButton = new FakeButton();
  const cancelButton = new FakeButton();
  const statusLine = { textContent: "" as string | null };
  const added: Array<[Pt, string, string]> = [];
  let focusBack = 0;
  const dialog = mountPlaceDialog({
    box,
    nameField,
    categoryField,
    errorLine,
    addButton,
    cancelButton,
    statusLine,
    add: (at, name, category) => void added.push([at, name, category]),
    restoreFocus: () => void (focusBack += 1),
  });
  return { box, nameField, categoryField, errorLine, addButton, cancelButton, statusLine, added, dialog, focusBack: () => focusBack };
}

describe("add-Place dialog", () => {
  it("starts closed, opens with an empty name and the default category, and focuses the name", () => {
    const t = dialogSetup();
    expect(t.box.hidden).toBe(true);
    t.dialog.open({ x: 10, y: 20 });
    expect(t.box.hidden).toBe(false);
    expect(t.dialog.isOpen).toBe(true);
    expect(t.nameField.value).toBe("");
    expect(t.categoryField.value).toBe("other");
    expect(t.nameField.focused).toBe(true);
  });

  it("adds with the typed name and category, closes and gives the focus back", () => {
    const t = dialogSetup();
    t.dialog.open({ x: 10, y: 20 });
    t.nameField.type(" Bank ");
    t.categoryField.type("service");
    t.addButton.click();
    expect(t.added).toEqual([[{ x: 10, y: 20 }, "Bank", "service"]]);
    expect(t.box.hidden).toBe(true);
    expect(t.dialog.isOpen).toBe(false);
    expect(t.focusBack()).toBe(1);
  });

  it("Enter in the name field adds", () => {
    const t = dialogSetup();
    t.dialog.open({ x: 1, y: 2 });
    t.nameField.type("Cafe");
    t.nameField.fire("keydown", { key: "Enter" });
    expect(t.added).toHaveLength(1);
  });

  it("a wrong name says why, marks the field, stays open and adds nothing", () => {
    const t = dialogSetup();
    t.dialog.open({ x: 1, y: 2 });
    t.nameField.type("   ");
    t.addButton.click();
    expect(t.added).toEqual([]);
    expect(t.box.hidden).toBe(false);
    expect(t.errorLine.hidden).toBe(false);
    expect(t.errorLine.textContent).toBe(placeError("name-empty", "add"));
    expect(t.nameField.attributes["aria-invalid"]).toBe("true");
    t.nameField.type("n".repeat(61));
    t.addButton.click();
    expect(t.errorLine.textContent).toBe(placeError("name-long", "add"));
    t.nameField.type("Fixed");
    t.categoryField.type("");
    t.addButton.click();
    expect(t.errorLine.textContent).toBe(placeError("category-empty", "add"));
    expect(t.categoryField.focused).toBe(true);
    expect(t.nameField.attributes["aria-invalid"]).toBe("false");
    t.categoryField.type("room");
    t.addButton.click();
    expect(t.added).toHaveLength(1);
    expect(t.errorLine.hidden).toBe(true);
  });

  it("Cancel and Escape add nothing and say so", () => {
    const t = dialogSetup();
    t.dialog.open({ x: 1, y: 2 });
    t.nameField.type("Bank");
    t.cancelButton.click();
    expect(t.added).toEqual([]);
    expect(t.box.hidden).toBe(true);
    expect(t.statusLine.textContent).toBe(status.placeAddCancelled);
    t.dialog.open({ x: 1, y: 2 });
    t.nameField.fire("keydown", { key: "Escape" });
    expect(t.box.hidden).toBe(true);
    expect(t.added).toEqual([]);
  });

  it("a new point while open moves the dialog and keeps what was typed", () => {
    const t = dialogSetup();
    t.dialog.open({ x: 1, y: 2 });
    t.nameField.type("Bank");
    t.dialog.open({ x: 7, y: 8 });
    expect(t.nameField.value).toBe("Bank");
    t.addButton.click();
    expect(t.added[0]![0]).toEqual({ x: 7, y: 8 });
  });
});

function detailsSetup(start: Document) {
  const form = new FakeBox();
  const nameField = new FakeField();
  const categoryField = new FakeField();
  const deleteButton = new FakeButton();
  const errorLine = new FakeNote();
  const statusLine = { textContent: "" as string | null };
  const steps: Document[] = [];
  let shown = start;
  const details = mountPlaceDetails({
    form,
    nameField,
    categoryField,
    deleteButton,
    errorLine,
    statusLine,
    getDocument: () => shown,
    commit: (doc) => {
      steps.push(doc);
      shown = doc;
    },
  });
  return { form, nameField, categoryField, deleteButton, errorLine, statusLine, steps, details, doc: () => shown };
}

function withBank(): Document {
  const r = addPlace(emptyDocument(), { x: 100, y: 100 }, "Bank", "service");
  return r.doc;
}

describe("Place details", () => {
  it("shows the fields for a selected Place only", () => {
    const doc = withBank();
    const t = detailsSetup(doc);
    expect(t.form.hidden).toBe(true);
    t.details.show(doc, { type: "place", id: "p1" });
    expect(t.form.hidden).toBe(false);
    expect(t.nameField.value).toBe("Bank");
    expect(t.categoryField.value).toBe("service");
    t.details.show(doc, { type: "node", id: "n1" });
    expect(t.form.hidden).toBe(true);
    t.details.show(doc, { type: "place", id: "zz" });
    expect(t.form.hidden).toBe(true);
    t.details.show(doc, null);
    expect(t.form.hidden).toBe(true);
  });

  it("rename is one History step", () => {
    const doc = withBank();
    const t = detailsSetup(doc);
    t.details.show(doc, { type: "place", id: "p1" });
    t.nameField.value = " Post office ";
    t.nameField.fire("change");
    expect(t.steps).toHaveLength(1);
    expect(t.doc().places[0]!.name).toBe("Post office");
    expect(t.statusLine.textContent).toBe(status.placeRenamed);
  });

  it("a category change is one History step, free text included", () => {
    const doc = withBank();
    const t = detailsSetup(doc);
    t.details.show(doc, { type: "place", id: "p1" });
    t.categoryField.value = "clinic wing";
    t.categoryField.fire("change");
    expect(t.steps).toHaveLength(1);
    expect(t.doc().places[0]!.category).toBe("clinic wing");
    expect(t.statusLine.textContent).toBe(status.placeCategoryChanged);
  });

  it("a wrong name says why, puts the old name back and keeps the Document", () => {
    const doc = withBank();
    const t = detailsSetup(doc);
    t.details.show(doc, { type: "place", id: "p1" });
    t.nameField.value = "";
    t.nameField.fire("change");
    expect(t.steps).toEqual([]);
    expect(t.nameField.value).toBe("Bank");
    expect(t.errorLine.hidden).toBe(false);
    expect(t.errorLine.textContent).toBe(placeError("name-empty", "change"));
    expect(t.nameField.attributes["aria-invalid"]).toBe("true");
    t.categoryField.value = "c".repeat(31);
    t.categoryField.fire("change");
    expect(t.errorLine.textContent).toBe(placeError("category-long", "change"));
    expect(t.categoryField.value).toBe("service");
  });

  it("the same name is not a History step", () => {
    const doc = withBank();
    const t = detailsSetup(doc);
    t.details.show(doc, { type: "place", id: "p1" });
    t.nameField.value = " Bank ";
    t.nameField.fire("change");
    expect(t.steps).toEqual([]);
    expect(t.nameField.value).toBe("Bank");
  });

  it("Delete place removes it as one step", () => {
    const doc = withBank();
    const t = detailsSetup(doc);
    t.details.show(doc, { type: "place", id: "p1" });
    t.deleteButton.click();
    expect(t.steps).toHaveLength(1);
    expect(t.doc().places).toEqual([]);
    expect(t.statusLine.textContent).toBe(status.deleted);
  });
});
