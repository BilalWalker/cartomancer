// Undo and redo keys pressed outside the drawing area.

import { describe, expect, it } from "vitest";

import { pageHistoryKey, takesText } from "../src/ui/page-keys.js";

const canvas = { tagName: "CANVAS" };
const button = { tagName: "BUTTON" };

describe("undo and redo keys on the page", () => {
  it("reads Ctrl+Z, Ctrl+Y and Ctrl+Shift+Z on a button, a list and the page itself", () => {
    expect(pageHistoryKey({ key: "z", ctrlKey: true, target: button }, canvas)).toBe("undo");
    expect(pageHistoryKey({ key: "Z", metaKey: true, target: button }, canvas)).toBe("undo");
    expect(pageHistoryKey({ key: "y", ctrlKey: true, target: { tagName: "SELECT" } }, canvas)).toBe("redo");
    expect(pageHistoryKey({ key: "Z", ctrlKey: true, shiftKey: true, target: { tagName: "BODY" } }, canvas)).toBe("redo");
    expect(pageHistoryKey({ key: "z", ctrlKey: true }, canvas)).toBe("undo");
  });

  it("leaves the drawing area alone: it reads its own keys, and one press is one step", () => {
    expect(pageHistoryKey({ key: "z", ctrlKey: true, target: canvas }, canvas)).toBeNull();
  });

  it("leaves a field that takes text its own undo", () => {
    for (const target of [
      { tagName: "INPUT", type: "text" },
      { tagName: "INPUT", type: "number" },
      { tagName: "INPUT" },
      { tagName: "TEXTAREA" },
      { tagName: "DIV", isContentEditable: true },
    ]) {
      expect(takesText(target)).toBe(true);
      expect(pageHistoryKey({ key: "z", ctrlKey: true, target }, canvas)).toBeNull();
    }
    for (const type of ["checkbox", "color", "range"]) {
      expect(pageHistoryKey({ key: "z", ctrlKey: true, target: { tagName: "INPUT", type } }, canvas)).toBe("undo");
    }
  });

  it("reads no other key", () => {
    expect(pageHistoryKey({ key: "z", target: button }, canvas)).toBeNull();
    expect(pageHistoryKey({ key: "Delete", target: button }, canvas)).toBeNull();
    expect(pageHistoryKey({ key: "v", ctrlKey: true, target: button }, canvas)).toBeNull();
    expect(takesText(null)).toBe(false);
  });
});
