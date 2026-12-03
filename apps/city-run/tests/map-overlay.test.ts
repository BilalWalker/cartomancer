import { describe, expect, it } from "vitest";
import {
  LAST_CONTROL_ID,
  MapOverlay,
  mapOverlayElementsFrom,
  type MapOverlayElements,
} from "../src/ui/map-overlay.js";
import { followMeLabel, showWholeCityLabel } from "../src/voice.js";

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

function setup(mounts = true, withLast = false) {
  const log: string[] = [];
  const doc: { activeElement: unknown } = { activeElement: null };
  const body = new Btn("body", doc, log);
  const canvas = new Btn("canvas", doc, log);
  const closeButton = new Btn("close", doc, log);
  const openButton = new Btn("open", doc, log);
  const wholeButton = Object.assign(new Btn("whole", doc, log), { textContent: "" as string | null });
  // A camera button after Close on the page, as "From above" is.
  const lastButton = new Btn("last", doc, log);
  const overlay = {
    hidden: true,
    contains(n: unknown) {
      return n === canvas || n === closeButton || n === wholeButton || (withLast && n === lastButton);
    },
  };
  let opens = 0;
  const els: MapOverlayElements = {
    overlay,
    canvas,
    closeButton,
    openButton,
    wholeButton,
    ...(withLast ? { lastControl: lastButton } : {}),
    doc,
    onMode: (mode) => log.push(`onMode:${mode}`),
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
  return { o, log, doc, body, canvas, closeButton, openButton, wholeButton, lastButton, overlay, ev, opens: () => opens };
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

  it("F and the button switch between the whole city and following, and the label names the next switch", () => {
    const s = setup();
    expect(s.wholeButton.textContent).toBe(showWholeCityLabel());
    const closed = s.ev();
    expect(s.o.handleKey("KeyF", closed)).toBe(false);
    expect(closed.prevented).toBe(false);
    s.o.open();
    expect(s.o.getMode()).toBe("follow");
    const e = s.ev();
    expect(s.o.handleKey("KeyF", e)).toBe(true);
    expect(e.prevented).toBe(true);
    expect(s.o.getMode()).toBe("whole");
    expect(s.wholeButton.textContent).toBe(followMeLabel());
    s.wholeButton.click();
    expect(s.o.getMode()).toBe("follow");
    expect(s.wholeButton.textContent).toBe(showWholeCityLabel());
    expect(s.log.filter((l) => l.startsWith("onMode"))).toEqual(["onMode:whole", "onMode:follow"]);
  });

  it("opens on follow again after closing in whole mode", () => {
    const s = setup();
    s.o.open();
    s.o.handleKey("KeyF", s.ev());
    s.o.close();
    s.o.open();
    expect(s.o.getMode()).toBe("follow");
    expect(s.wholeButton.textContent).toBe(showWholeCityLabel());
  });

  it("the Tab trap leaves the whole button to the browser and still wraps at the close button", () => {
    const s = setup();
    s.o.open();
    s.wholeButton.focus();
    const forward = s.ev();
    expect(s.o.handleKey("Tab", forward)).toBe(false);
    const back = s.ev();
    back.shiftKey = true;
    expect(s.o.handleKey("Tab", back)).toBe(false);
    s.closeButton.focus();
    const wrap = s.ev();
    expect(s.o.handleKey("Tab", wrap)).toBe(true);
    expect(s.doc.activeElement).toBe(s.canvas);
  });

  it("with controls after Close, Tab leaves Close to the browser and wraps at the last control", () => {
    const s = setup(true, true);
    s.o.open();
    s.closeButton.focus();
    const onward = s.ev();
    expect(s.o.handleKey("Tab", onward)).toBe(false);
    expect(onward.prevented).toBe(false);
    s.lastButton.focus();
    const wrap = s.ev();
    expect(s.o.handleKey("Tab", wrap)).toBe(true);
    expect(wrap.prevented).toBe(true);
    expect(s.doc.activeElement).toBe(s.canvas);
    const back = s.ev();
    back.shiftKey = true;
    expect(s.o.handleKey("Tab", back)).toBe(true);
    expect(s.doc.activeElement).toBe(s.lastButton);
  });

  it("the page's last control is the From above button, when the page has one", () => {
    const made = new Map<string, object>();
    const page = (ids: readonly string[]) => ({
      activeElement: null,
      getElementById: (id: string) => (ids.includes(id) ? (made.get(id) ?? made.set(id, { id }).get(id)) : null),
    });
    const handlers = { onOpen: () => true, onClose: () => {}, onMode: () => {} };
    const own = ["map-overlay", "full-map", "map-close", "map-button", "map-whole"];
    expect(mapOverlayElementsFrom(page(own), handlers).lastControl).toBeUndefined();
    const withCamera = mapOverlayElementsFrom(page([...own, LAST_CONTROL_ID]), handlers);
    expect(withCamera.lastControl).toBe(made.get("map-flat"));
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
    expect(s.wholeButton.listeners).toHaveLength(0);
  });
});

describe("mapOverlayElementsFrom", () => {
  it("throws naming a missing id", () => {
    const doc = { getElementById: (id: string) => (id === "full-map" ? {} : null), activeElement: null };
    expect(() =>
      mapOverlayElementsFrom(doc, { onOpen: () => true, onClose: () => {}, onMode: () => {} }),
    ).toThrow(/map-overlay/);
  });
});
