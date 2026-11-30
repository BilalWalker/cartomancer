import { describe, expect, it } from "vitest";
import {
  MapOverlay,
  mapOverlayElementsFrom,
  type MapOverlayElements,
} from "../src/ui/map-overlay.js";

class Btn {
  listeners: Array<() => void> = [];
  constructor(
    private readonly name: string,
    private readonly doc: { activeElement: unknown },
    private readonly log: string[],
  ) {}
  focus(): void {
    this.doc.activeElement = this;
    this.log.push(`focus:${this.name}`);
  }
  addEventListener(_t: "click", l: () => void): void {
    this.listeners.push(l);
  }
  removeEventListener(_t: "click", l: () => void): void {
    this.listeners = this.listeners.filter((x) => x !== l);
  }
  click(): void {
    for (const l of [...this.listeners]) l();
  }
}

function setup(mounts = true) {
  const log: string[] = [];
  const doc: { activeElement: unknown } = { activeElement: null };
  const body = new Btn("body", doc, log);
  const canvas = new Btn("canvas", doc, log);
  const closeButton = new Btn("close", doc, log);
  const openButton = new Btn("open", doc, log);
  const overlay = {
    hidden: true,
    contains(n: unknown) {
      return n === canvas || n === closeButton;
    },
  };
  let opens = 0;
  const els: MapOverlayElements = {
    overlay,
    canvas,
    closeButton,
    openButton,
    doc,
    onOpen: () => {
      opens += 1;
      log.push(`onOpen(hidden=${overlay.hidden})`);
      return mounts;
    },
    onClose: () => log.push("onClose"),
  };
  doc.activeElement = body;
  const o = new MapOverlay(els);
  const ev = () => {
    const e = { prevented: false, shiftKey: false, preventDefault() { e.prevented = true; } };
    return e;
  };
  return { o, log, doc, body, canvas, closeButton, openButton, overlay, ev, opens: () => opens };
}

describe("MapOverlay", () => {
  it("M un-hides before onOpen, focuses the canvas, returns focus on Escape", () => {
    const s = setup();
    const e = s.ev();
    expect(s.o.handleKey("KeyM", e)).toBe(true);
    expect(e.prevented).toBe(true);
    expect(s.log[0]).toBe("onOpen(hidden=false)");
    expect(s.doc.activeElement).toBe(s.canvas);
    expect(s.o.isOpen()).toBe(true);
    expect(s.o.handleKey("Escape", s.ev())).toBe(true);
    expect(s.log).toContain("onClose");
    expect(s.overlay.hidden).toBe(true);
    expect(s.doc.activeElement).toBe(s.body);
    expect(s.o.isOpen()).toBe(false);
  });

  it("opening by the button returns focus to the button on close", () => {
    const s = setup();
    s.openButton.focus();
    s.openButton.click();
    expect(s.o.isOpen()).toBe(true);
    s.closeButton.click();
    expect(s.o.isOpen()).toBe(false);
    expect(s.doc.activeElement).toBe(s.openButton);
  });

  it("closing lets go of focus at once when the opener is the page body", () => {
    const s = setup();
    // The real body ignores focus(); the close button then keeps focus.
    (s.body as { focus(): void }).focus = () => {};
    (s.closeButton as unknown as { blur(): void }).blur = () => {
      s.doc.activeElement = s.body;
    };
    s.doc.activeElement = s.body;
    s.o.open();
    s.closeButton.focus();
    s.o.close();
    expect(s.overlay.contains(s.doc.activeElement)).toBe(false);
  });

  it("a failed mount hides again, restores focus and stays closed", () => {
    const s = setup(false);
    expect(s.o.open()).toBe(false);
    expect(s.overlay.hidden).toBe(true);
    expect(s.o.isOpen()).toBe(false);
    expect(s.doc.activeElement).toBe(s.body);
  });

  it("Tab and Shift+Tab wrap inside the overlay", () => {
    const s = setup();
    s.o.open();
    s.closeButton.focus();
    const e1 = s.ev();
    expect(s.o.handleKey("Tab", e1)).toBe(true);
    expect(e1.prevented).toBe(true);
    expect(s.doc.activeElement).toBe(s.canvas);
    const e2 = s.ev();
    e2.shiftKey = true;
    expect(s.o.handleKey("Tab", e2)).toBe(true);
    expect(e2.prevented).toBe(true);
    expect(s.doc.activeElement).toBe(s.closeButton);
    const e3 = s.ev();
    expect(s.o.handleKey("Tab", e3)).toBe(true);
    s.canvas.focus();
    const e4 = s.ev();
    expect(s.o.handleKey("Tab", e4)).toBe(false);
    expect(e4.prevented).toBe(false);
  });

  it("does not consume M while open or Escape while closed", () => {
    const s = setup();
    expect(s.o.handleKey("Escape", s.ev())).toBe(false);
    s.o.open();
    expect(s.o.handleKey("KeyM", s.ev())).toBe(false);
    expect(s.o.handleKey("ArrowLeft", s.ev())).toBe(false);
    expect(s.o.isOpen()).toBe(true);
  });

  it("opening twice calls onOpen once", () => {
    const s = setup();
    s.o.open();
    s.o.open();
    expect(s.opens()).toBe(1);
  });

  it("dispose removes the listeners", () => {
    const s = setup();
    s.o.dispose();
    s.openButton.click();
    expect(s.o.isOpen()).toBe(false);
    expect(s.openButton.listeners).toHaveLength(0);
    expect(s.closeButton.listeners).toHaveLength(0);
  });
});

describe("mapOverlayElementsFrom", () => {
  it("throws naming a missing id", () => {
    const doc = { getElementById: (id: string) => (id === "full-map" ? {} : null), activeElement: null };
    expect(() =>
      mapOverlayElementsFrom(doc, { onOpen: () => true, onClose: () => {} }),
    ).toThrow(/map-overlay/);
  });
});
