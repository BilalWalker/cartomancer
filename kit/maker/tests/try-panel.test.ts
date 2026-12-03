// The Try_It panel with a fake mount: options passed, the Flat or Tilted
// switch, updates through the Debouncer, no way, and a ViewError that leaves
// the rest of the page alone.
import { Engine } from "@kit/index.js";
import type { FullMapCanvas, FullMapEngine, FullMapHandle, FullMapMountOptions, FullMapSelection, ImageLookup, LiveRegionElement } from "@kit/index.js";
import { describe, expect, it } from "vitest";
import { CHECK_DELAY_MS } from "../src/model/debounce.js";
import type { Document } from "../src/model/types.js";
import { mountTryPanel } from "../src/ui/try-panel.js";
import type { ChoiceListLike, ChoiceOption, TryButtonLike, TryPanel } from "../src/ui/try-panel.js";
import * as voice from "../src/voice.js";
import { FakeButton, FakeNote } from "./fake-dom.js";
import { emptyDocument } from "./generators.js";

/** Two Places on one road, and a third on a road of its own. */
function townDoc(opts: { barn?: boolean } = {}): Document {
  const doc = emptyDocument();
  doc.nodes = [
    { id: "n1", x: 0, y: 100 },
    { id: "n2", x: 200, y: 100 },
    { id: "n3", x: 0, y: 400 },
    { id: "n4", x: 200, y: 400 },
  ];
  doc.roads = [{ id: "r1", fromNodeId: "n1", toNodeId: "n2", width: 8, kind: "side" }];
  doc.places = [
    { id: "p1", name: "Gate", category: "shop", x: 10, y: 100 },
    { id: "p2", name: "Hall", category: "shop", x: 190, y: 100 },
  ];
  if (opts.barn === true) {
    doc.roads.push({ id: "r2", fromNodeId: "n3", toNodeId: "n4", width: 8, kind: "side" });
    doc.places.push({ id: "p3", name: "Barn", category: "shop", x: 100, y: 400 });
  }
  return doc;
}

class FakeList implements ChoiceListLike {
  value = "";
  disabled = false;
  options: readonly ChoiceOption[] = [];
  setCalls = 0;
  private readonly listeners: Array<() => void> = [];
  setOptions(options: readonly ChoiceOption[]): void {
    this.options = options;
    this.setCalls += 1;
  }
  addEventListener(_type: string, listener: () => void): void {
    this.listeners.push(listener);
  }
  choose(value: string): void {
    this.value = value;
    for (const fn of this.listeners) fn();
  }
}

class FakeScheduler {
  time = 0;
  private readonly waiting: Array<{ at: number; fn: () => void; live: boolean }> = [];
  now(): number {
    return this.time;
  }
  after(ms: number, fn: () => void): () => void {
    const entry = { at: this.time + ms, fn, live: true };
    this.waiting.push(entry);
    return () => {
      entry.live = false;
    };
  }
  advance(ms: number): void {
    this.time += ms;
    for (const entry of this.waiting.filter((e) => e.live && e.at <= this.time)) {
      entry.live = false;
      entry.fn();
    }
  }
}

interface Mounted {
  options: FullMapMountOptions;
  engine: FullMapEngine;
  canvas: FullMapCanvas;
  destroyed: number;
  fits: number;
  resizes: number;
}

interface Rig {
  panel: TryPanel;
  mounts: Mounted[];
  scheduler: FakeScheduler;
  startList: FakeList;
  destinationList: FakeList;
  flat: FakeButton;
  tilted: FakeButton;
  mode: FakeButton;
  fit: FakeButton;
  guidance: FakeNote;
  message: FakeNote;
  canvas: FullMapCanvas;
  live: LiveRegionElement;
  /** The next mounts fail with this message. */
  failWith: { message: string | undefined };
  select(selection: FullMapSelection): void;
}

function rig(extra: { images?: ImageLookup } = {}): Rig {
  const mounts: Mounted[] = [];
  const failWith: { message: string | undefined } = { message: undefined };
  const scheduler = new FakeScheduler();
  const startList = new FakeList();
  const destinationList = new FakeList();
  const flat = new FakeButton();
  const tilted = new FakeButton();
  const mode = new FakeButton();
  const fit = new FakeButton();
  const guidance = new FakeNote();
  const message = new FakeNote();
  const canvas = {} as unknown as FullMapCanvas;
  const live = {} as unknown as LiveRegionElement;
  const asButton = (b: FakeButton): TryButtonLike => b as unknown as TryButtonLike;
  const panel = mountTryPanel({
    scheduler,
    makeEngine: () => new Engine(),
    mount: (c, engine, options) => {
      if (failWith.message !== undefined) return { message: failWith.message };
      const record: Mounted = { options: options ?? {}, engine, canvas: c, destroyed: 0, fits: 0, resizes: 0 };
      mounts.push(record);
      return {
        destroy: () => void (record.destroyed += 1),
        fit: () => {
          record.fits += 1;
          return undefined;
        },
        resize: () => {
          record.resizes += 1;
          return undefined;
        },
      } as unknown as FullMapHandle;
    },
    canvas,
    liveRegion: live,
    startList,
    destinationList,
    flatButton: asButton(flat),
    tiltedButton: asButton(tilted),
    modeButton: asButton(mode),
    fitButton: asButton(fit),
    guidanceLine: guidance,
    messageLine: message,
    ...extra,
  });
  return {
    panel,
    mounts,
    scheduler,
    startList,
    destinationList,
    flat,
    tilted,
    mode,
    fit,
    guidance,
    message,
    canvas,
    live,
    failWith,
    select: (selection) => {
      const current = mounts[mounts.length - 1];
      if (current === undefined || current.options.onSelect === undefined) throw new Error("no view mounted");
      current.options.onSelect(selection);
    },
  };
}

function ready(doc: Document = townDoc()): Rig {
  const r = rig();
  r.panel.sizeChanged(300, 200);
  r.panel.runNow(doc);
  return r;
}

describe("Try_It panel: mounting", () => {
  it("mounts nothing until the canvas has a size, and says nothing about it", () => {
    const r = rig();
    r.panel.runNow(townDoc());
    expect(r.mounts).toHaveLength(0);
    r.panel.sizeChanged(0, 0);
    r.panel.sizeChanged(300, 0);
    expect(r.mounts).toHaveLength(0);
    expect(r.message.hidden).toBe(true);
    expect(r.guidance.textContent).toBe(voice.tryChooseDestination);
    r.panel.sizeChanged(300, 200);
    expect(r.mounts).toHaveLength(1);
    expect(r.panel.shown).toBe(true);
    expect(r.message.hidden).toBe(true);
  });

  it("passes the canvas, the Engine and the options the design lists", () => {
    const r = ready();
    const [m] = r.mounts;
    expect(m!.canvas).toBe(r.canvas);
    expect(m!.options.tilted).toBe(false);
    expect(m!.options.liveRegion).toBe(r.live);
    expect(typeof m!.options.onSelect).toBe("function");
    expect(typeof m!.options.onNotice).toBe("function");
    expect(m!.engine.getMapVersion()).toBe(1);
  });

  it("shows a note from the view in the panel and clears it when a size returns", () => {
    const r = ready();
    r.mounts[0]!.options.onNotice?.({ message: "A road was left out." });
    expect(r.message.textContent).toContain("A road was left out.");
    r.panel.sizeChanged(0, 0);
    r.panel.sizeChanged(320, 240);
    expect(r.message.hidden).toBe(true);
    expect(r.mounts).toHaveLength(1);
    expect(r.mounts[0]!.resizes).toBe(1);
  });

  it("fills the lists from the Places, starting at the first one", () => {
    const r = ready();
    expect(r.startList.options.map((o) => o.label)).toEqual([voice.tryChoosePlace, "Gate", "Hall"]);
    expect(r.startList.value).toBe("p1");
    expect(r.destinationList.value).toBe("");
    expect(r.startList.disabled).toBe(false);
  });
});

describe("Try_It panel: pictures", () => {
  it("passes the page's pictures to the view, and mounts it again when a picture is read", () => {
    const images: ImageLookup = () => undefined;
    const r = rig({ images });
    r.panel.sizeChanged(300, 200);
    r.panel.runNow(townDoc());
    expect(r.mounts).toHaveLength(1);
    expect(r.mounts[0]!.options.images).toBe(images);
    r.panel.picturesChanged();
    expect(r.mounts[0]!.destroyed).toBe(1);
    expect(r.mounts).toHaveLength(2);
    expect(r.mounts[1]!.options.images).toBe(images);
  });

  it("passes no pictures when the page has none, and does nothing on a picture before a view is mounted", () => {
    const r = rig();
    r.panel.picturesChanged();
    expect(r.mounts).toHaveLength(0);
    r.panel.sizeChanged(300, 200);
    r.panel.runNow(townDoc());
    expect("images" in r.mounts[0]!.options).toBe(false);
  });
});

describe("Try_It panel: Flat or Tilted", () => {
  it("destroys the view and mounts again on the same canvas", () => {
    const r = ready();
    r.tilted.click();
    expect(r.mounts).toHaveLength(2);
    expect(r.mounts[0]!.destroyed).toBe(1);
    expect(r.mounts[1]!.options.tilted).toBe(true);
    expect(r.mounts[1]!.canvas).toBe(r.canvas);
    expect(r.panel.view).toBe("tilted");
    expect(r.tilted.attributes["aria-pressed"]).toBe("true");
    expect(r.flat.attributes["aria-pressed"]).toBe("false");
    r.tilted.click();
    expect(r.mounts).toHaveLength(2);
    r.flat.click();
    expect(r.mounts).toHaveLength(3);
    expect(r.mounts[2]!.options.tilted).toBe(false);
    expect(r.mounts[1]!.destroyed).toBe(1);
  });

  it("keeps the destination across the switch", () => {
    const r = ready();
    r.destinationList.choose("p2");
    r.tilted.click();
    expect(r.panel.probe().destination).toEqual({ placeId: "p2" });
    expect(r.panel.probe().routeLength).toBeGreaterThan(0);
  });
});

describe("Try_It panel: start and destination", () => {
  it("a click on the map sets the destination and shows the way", () => {
    const r = ready();
    r.select({ kind: "place", placeId: "p2" });
    const probe = r.panel.probe();
    expect(probe.destination).toEqual({ placeId: "p2" });
    expect(probe.routeLength).toBeGreaterThan(0);
    expect(r.guidance.textContent).not.toBe("");
    expect(r.guidance.textContent).not.toBe(voice.tryChooseDestination);
    expect(r.destinationList.value).toBe("p2");
  });

  it("Next click sets Start moves the start once and keeps the destination", () => {
    const r = ready();
    r.select({ kind: "place", placeId: "p2" });
    r.mode.click();
    expect(r.panel.clickMode).toBe("start");
    expect(r.mode.textContent).toBe(voice.tryNextClickSets("start"));
    expect(r.mode.attributes["aria-pressed"]).toBe("true");
    r.select({ kind: "point", point: { x: 100, y: 100 } });
    const probe = r.panel.probe();
    expect(probe.start).toEqual({ point: { x: 100, y: 100 } });
    expect(probe.destination).toEqual({ placeId: "p2" });
    expect(probe.routeLength).toBeGreaterThan(0);
    expect(r.panel.clickMode).toBe("destination");
    expect(r.mode.textContent).toBe(voice.tryNextClickSets("destination"));
    expect(r.startList.options[0]!.label).toBe(voice.trySpot);
  });

  it("the lists choose the start and the destination, and the empty choice changes nothing", () => {
    const r = ready();
    r.destinationList.choose("p2");
    r.startList.choose("p2");
    expect(r.panel.probe().start).toEqual({ placeId: "p2" });
    r.destinationList.choose("");
    expect(r.panel.probe().destination).toEqual({ placeId: "p2" });
    expect(r.destinationList.value).toBe("p2");
  });

  it("does not rebuild a list when its places did not change", () => {
    const r = ready();
    const calls = r.destinationList.setCalls;
    r.destinationList.choose("p2");
    r.startList.choose("p2");
    expect(r.destinationList.setCalls).toBe(calls);
  });
});

describe("Try_It panel: updates from the Document", () => {
  it("loads 250 ms after the last change, and keeps the destination", () => {
    const r = ready();
    r.destinationList.choose("p2");
    const longer = townDoc();
    longer.nodes[1] = { id: "n2", x: 300, y: 100 };
    r.panel.documentChanged(longer);
    r.scheduler.advance(CHECK_DELAY_MS - 1);
    expect(r.panel.probe().mapVersion).toBe(1);
    r.panel.documentChanged(longer);
    r.scheduler.advance(CHECK_DELAY_MS - 1);
    expect(r.panel.probe().mapVersion).toBe(1);
    r.scheduler.advance(1);
    const probe = r.panel.probe();
    expect(probe.mapVersion).toBe(2);
    expect(probe.destination).toEqual({ placeId: "p2" });
    expect(probe.routeLength).toBeGreaterThan(0);
    expect(r.mounts).toHaveLength(1);
  });

  it("mounts again when a blank map gets its first content, so the view frames it", () => {
    const r = ready(emptyDocument());
    expect(r.mounts).toHaveLength(1);
    r.mounts[0]!.options.onNotice?.({ message: "The map is empty, so only the ground is drawn." });
    expect(r.message.hidden).toBe(false);

    r.panel.runNow(townDoc());
    expect(r.mounts).toHaveLength(2);
    expect(r.mounts[0]!.destroyed).toBe(1);
    expect(r.mounts[1]!.canvas).toBe(r.canvas);
    expect(r.message.hidden).toBe(true);

    // Later edits keep the view, and with it the user's camera.
    const longer = townDoc();
    longer.nodes[1] = { id: "n2", x: 300, y: 100 };
    r.panel.runNow(longer);
    expect(r.mounts).toHaveLength(2);
  });

  it("mounts again when another map is opened over one with content, and keeps the view for plain edits", () => {
    const r = ready(townDoc());
    expect(r.mounts).toHaveLength(1);

    // An edit keeps the camera.
    const edited = townDoc();
    edited.nodes[1] = { id: "n2", x: 300, y: 100 };
    r.panel.runNow(edited);
    expect(r.mounts).toHaveLength(1);

    // Open or New: the view is built again and frames the new map.
    r.panel.willReplace();
    r.panel.runNow(townDoc({ barn: true }));
    expect(r.mounts).toHaveLength(2);
    expect(r.mounts[0]!.destroyed).toBe(1);
    expect(r.mounts[1]!.canvas).toBe(r.canvas);

    // The flag is used up: the next edit keeps the camera again.
    r.panel.runNow(townDoc());
    expect(r.mounts).toHaveLength(2);
  });

  it("says plainly when a deleted road leaves no way, and has no route", () => {
    const r = ready(townDoc({ barn: true }));
    r.destinationList.choose("p3");
    const probe = r.panel.probe();
    expect(probe.noWay).not.toBeNull();
    expect(probe.routeLength).toBeNull();
    expect(r.guidance.textContent).toBe(probe.noWay);

    const joined = townDoc({ barn: true });
    joined.roads.push({ id: "r3", fromNodeId: "n2", toNodeId: "n4", width: 8, kind: "side" });
    r.panel.runNow(joined);
    expect(r.panel.probe().noWay).toBeNull();
    expect(r.panel.probe().routeLength).toBeGreaterThan(0);

    r.panel.runNow(townDoc({ barn: true }));
    expect(r.panel.probe().noWay).not.toBeNull();
    expect(r.panel.probe().routeLength).toBeNull();
  });

  it("clears a deleted destination and says so", () => {
    const r = ready();
    r.destinationList.choose("p2");
    const without = townDoc();
    without.places = without.places.filter((p) => p.id !== "p2");
    r.panel.runNow(without);
    expect(r.panel.probe().destination).toBeNull();
    expect(r.message.textContent).toContain(voice.tryNotes["destination-deleted"]);
    expect(r.destinationList.options.map((o) => o.value)).toEqual(["", "p1"]);
  });

  it("keeps the last working map when a change is refused, and says so", () => {
    const r = ready();
    r.destinationList.choose("p2");
    const broken = townDoc();
    broken.roads.push({ id: "r9", fromNodeId: "missing", toNodeId: "n1", width: 8, kind: "side" });
    r.panel.runNow(broken);
    expect(r.message.hidden).toBe(false);
    expect(r.message.textContent).toContain(voice.tryItKeptOldMap("").trim());
    expect(r.panel.probe().mapVersion).toBe(1);
    expect(r.panel.probe().routeLength).toBeGreaterThan(0);
    r.panel.runNow(townDoc());
    expect(r.message.hidden).toBe(true);
  });

  it("without a road there is nothing to try and the guidance says so", () => {
    const r = ready(emptyDocument());
    expect(r.guidance.textContent).toBe(voice.tryItDrawRoadFirst);
    expect(r.startList.disabled).toBe(true);
  });
});

describe("Try_It panel: Fit", () => {
  it("fits the view on request", () => {
    const r = ready();
    r.fit.click();
    expect(r.mounts[0]!.fits).toBe(1);
  });

  it("offers Fit when the map size changed, and drops the offer after Fit", () => {
    const r = ready();
    const bigger = townDoc();
    bigger.size = { width: 1600, height: 1200 };
    r.panel.runNow(bigger);
    expect(r.message.textContent).toContain(voice.tryFitOffer);
    r.fit.click();
    expect(r.message.hidden).toBe(true);
  });
});

describe("Try_It panel: a ViewError", () => {
  it("is shown in the panel while the session and the lists keep working", () => {
    const r = rig();
    r.failWith.message = "The canvas has no 2D context.";
    r.panel.sizeChanged(300, 200);
    expect(() => r.panel.runNow(townDoc())).not.toThrow();
    expect(r.panel.shown).toBe(false);
    expect(r.message.hidden).toBe(false);
    expect(r.message.textContent).toBe(voice.viewError("The canvas has no 2D context."));

    // The panel's own parts go on working without a view.
    r.destinationList.choose("p2");
    expect(r.panel.probe().routeLength).toBeGreaterThan(0);
    r.panel.runNow(townDoc());
    expect(r.panel.probe().mapVersion).toBe(2);

    // Switching mounts again; when it works the note is gone.
    r.failWith.message = undefined;
    r.tilted.click();
    expect(r.panel.shown).toBe(true);
    expect(r.message.hidden).toBe(true);
  });

  it("is tried again when a size returns", () => {
    const r = rig();
    r.failWith.message = "The canvas is too large.";
    r.panel.sizeChanged(300, 200);
    r.panel.runNow(townDoc());
    expect(r.panel.shown).toBe(false);
    r.failWith.message = undefined;
    r.panel.sizeChanged(0, 0);
    r.panel.sizeChanged(300, 200);
    expect(r.panel.shown).toBe(true);
    expect(r.message.hidden).toBe(true);
  });
});

describe("Try_It panel: probe and end", () => {
  it("fills every probe field before the first load and after a route", () => {
    const r = rig();
    expect(r.panel.probe()).toEqual({
      start: null,
      destination: null,
      routeLength: null,
      rerouteCount: 0,
      mapVersion: 0,
      noWay: null,
      view: "flat",
      viewShown: false,
    });
    r.panel.sizeChanged(300, 200);
    r.panel.runNow(townDoc());
    r.destinationList.choose("p2");
    const probe = r.panel.probe();
    expect(probe).toMatchObject({ start: { placeId: "p1" }, destination: { placeId: "p2" }, mapVersion: 1, view: "flat", viewShown: true });
    expect(probe.routeLength).toBeGreaterThan(0);
  });

  it("destroy drops the view and a waiting load", () => {
    const r = ready();
    r.panel.documentChanged(townDoc());
    r.panel.destroy();
    r.scheduler.advance(CHECK_DELAY_MS);
    expect(r.mounts[0]!.destroyed).toBe(1);
    expect(r.panel.probe().mapVersion).toBe(1);
  });
});
