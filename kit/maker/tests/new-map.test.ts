// The New map dialog: size checks, plain errors, confirmation, enabled states.

import { describe, expect, it } from "vitest";
import { blankDocument } from "../src/model/blank.js";
import { newDocument, parseNewMapSize, parseSizeText } from "../src/model/new-map.js";
import { SavedMark } from "../src/model/saved-mark.js";
import type { Document } from "../src/model/types.js";
import { mountNewMapDialog } from "../src/ui/new-map-dialog.js";
import { newMapErrors, pageText, statusNewMap, statusNewMapCancelled } from "../src/voice.js";
import { FakeBox, FakeButton, FakeField, FakeNote } from "./fake-dom.js";

describe("size text", () => {
  it("accepts whole numbers from 100 to 4000, also with spaces around", () => {
    expect(parseSizeText("100")).toBe(100);
    expect(parseSizeText("4000")).toBe(4000);
    expect(parseSizeText("  800 ")).toBe(800);
    expect(parseSizeText("600.0")).toBe(600);
  });

  it("names the reason for everything else", () => {
    expect(parseSizeText("")).toBe("empty");
    expect(parseSizeText("   ")).toBe("empty");
    expect(parseSizeText("wide")).toBe("not-number");
    expect(parseSizeText("1e3")).toBe("not-number");
    expect(parseSizeText("12.5")).toBe("not-whole");
    expect(parseSizeText("99")).toBe("out-of-range");
    expect(parseSizeText("4001")).toBe("out-of-range");
    expect(parseSizeText("-300")).toBe("out-of-range");
  });

  it("lists every wrong field, width first", () => {
    expect(parseNewMapSize("800", "600")).toEqual({ size: { width: 800, height: 600 } });
    expect(parseNewMapSize("50", "x")).toEqual({
      problems: [
        { field: "width", code: "out-of-range" },
        { field: "height", code: "not-number" },
      ],
    });
    expect(parseNewMapSize("800", "")).toEqual({ problems: [{ field: "height", code: "empty" }] });
  });

  it("makes an empty Document with the kit's default style", () => {
    const doc = newDocument({ width: 300, height: 400 });
    expect(doc.size).toEqual({ width: 300, height: 400 });
    expect(doc.style).toEqual({ colors: {}, lineStyles: {} });
    expect([doc.nodes, doc.roads, doc.places, doc.blockedAreas, doc.props].map((l) => l.length)).toEqual([0, 0, 0, 0, 0]);
  });

  it("names the field in the error words and says the map is unchanged", () => {
    const text = newMapErrors([{ field: "height", code: "out-of-range" }]);
    expect(text).toContain("map height");
    expect(text).toContain("100 to 4000");
    expect(text).toContain("unchanged");
    expect(text).not.toContain("map width");
  });
});

describe("saved mark", () => {
  it("is dirty for any other Document until marked", () => {
    const a = blankDocument({ width: 800, height: 600 });
    const b = { ...a };
    const mark = new SavedMark(a);
    expect(mark.isDirty(a)).toBe(false);
    expect(mark.isDirty(b)).toBe(true);
    mark.mark(b);
    expect(mark.isDirty(b)).toBe(false);
    expect(mark.isDirty(a)).toBe(true);
  });
});

function setup(dirty: boolean) {
  const t = {
    box: new FakeBox(),
    widthField: new FakeField(),
    heightField: new FakeField(),
    errorLine: new FakeNote(),
    confirmLine: new FakeNote(),
    openButton: new FakeButton(),
    createButton: new FakeButton(),
    discardButton: new FakeButton(),
    cancelButton: new FakeButton(),
    statusLine: { textContent: "" as string | null },
    applied: [] as Document[],
    dirty,
    closed: { count: 0 },
  };
  const dialog = mountNewMapDialog({
    ...t,
    isDirty: () => t.dirty,
    apply: (doc) => void t.applied.push(doc),
    onClosed: () => void (t.closed.count += 1),
  });
  return { ...t, dialog };
}

describe("New map dialog", () => {
  it("starts closed and opens with 800 by 600 and the focus on the width", () => {
    const t = setup(false);
    expect(t.box.hidden).toBe(true);
    expect(t.dialog.stage).toBe("closed");
    t.openButton.click();
    expect(t.box.hidden).toBe(false);
    expect(t.dialog.stage).toBe("form");
    expect([t.widthField.value, t.heightField.value]).toEqual(["800", "600"]);
    expect(t.widthField.focused).toBe(true);
    expect(t.confirmLine.hidden).toBe(true);
    expect(t.discardButton.hidden).toBe(true);
    expect(t.createButton.hidden).toBe(false);
    expect(t.openButton.attributes["aria-expanded"]).toBe("true");
  });

  it("calls onClosed on create and on cancel, not on refused input", () => {
    const t = setup(false);
    t.openButton.click();
    t.heightField.value = "5000";
    t.createButton.click();
    expect(t.closed.count).toBe(0);
    t.heightField.value = "300";
    t.createButton.click();
    expect(t.closed.count).toBe(1);
    t.openButton.click();
    t.cancelButton.click();
    expect(t.closed.count).toBe(2);
  });

  it("names the wrong field, keeps the Document and stays open", () => {
    const t = setup(false);
    t.openButton.click();
    t.heightField.value = "5000";
    t.createButton.click();
    expect(t.applied).toHaveLength(0);
    expect(t.dialog.stage).toBe("form");
    expect(t.errorLine.hidden).toBe(false);
    expect(t.errorLine.textContent).toContain("map height");
    expect(t.errorLine.textContent).not.toContain("map width");
    expect(t.heightField.attributes["aria-invalid"]).toBe("true");
    expect(t.widthField.attributes["aria-invalid"]).toBe("false");
    expect(t.heightField.focused).toBe(true);
  });

  it("names both fields when both are wrong, and clears the errors on a good try", () => {
    const t = setup(false);
    t.openButton.click();
    t.widthField.value = "";
    t.heightField.value = "tall";
    t.createButton.click();
    expect(t.errorLine.textContent).toContain("map width");
    expect(t.errorLine.textContent).toContain("map height");
    expect(t.widthField.focused).toBe(true);
    t.widthField.value = "300";
    t.heightField.value = "200";
    t.createButton.click();
    expect(t.errorLine.hidden).toBe(true);
    expect(t.applied).toHaveLength(1);
  });

  it("makes the new Document at once when there are no changes", () => {
    const t = setup(false);
    t.openButton.click();
    t.widthField.value = "1200";
    t.heightField.value = "900";
    t.createButton.click();
    expect(t.applied).toHaveLength(1);
    expect(t.applied[0]!.size).toEqual({ width: 1200, height: 900 });
    expect(t.applied[0]!.style).toEqual({ colors: {}, lineStyles: {} });
    expect(t.dialog.stage).toBe("closed");
    expect(t.box.hidden).toBe(true);
    expect(t.statusLine.textContent).toBe(statusNewMap(1200, 900));
  });

  it("asks for confirmation when there are changes, and makes nothing before the answer", () => {
    const t = setup(true);
    t.openButton.click();
    t.createButton.click();
    expect(t.applied).toHaveLength(0);
    expect(t.dialog.stage).toBe("confirm");
    expect(t.confirmLine.hidden).toBe(false);
    expect(t.discardButton.hidden).toBe(false);
    expect(t.createButton.hidden).toBe(true);
    expect(t.discardButton.focused).toBe(true);
    t.discardButton.click();
    expect(t.applied).toHaveLength(1);
    expect(t.applied[0]!.size).toEqual({ width: 800, height: 600 });
    expect(t.dialog.stage).toBe("closed");
  });

  it("keeps the Document when the confirmation is cancelled or Escape is pressed", () => {
    const t = setup(true);
    t.openButton.click();
    t.createButton.click();
    t.cancelButton.click();
    expect(t.applied).toHaveLength(0);
    expect(t.dialog.stage).toBe("closed");
    expect(t.statusLine.textContent).toBe(statusNewMapCancelled);
    t.openButton.click();
    t.createButton.click();
    t.box.fire("keydown", { key: "Escape" });
    expect(t.applied).toHaveLength(0);
    expect(t.dialog.stage).toBe("closed");
    // The discard button does nothing once the dialog is closed.
    t.discardButton.click();
    expect(t.applied).toHaveLength(0);
  });

  it("keeps the words of the confirmation in the voice file", () => {
    expect(pageText.newMapConfirm).toContain("not saved");
  });
});
