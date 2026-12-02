import { describe, expect, it } from "vitest";
import { announceThrottled, flushAnnouncement } from "../src/core/announce-throttle.js";
import { createLiveRegion } from "../src/dom/live-region.js";

const el = () => ({ textContent: "" as string | null });

describe("announceThrottled", () => {
  it("writes nothing when the text is unchanged", () => {
    const e = el();
    expect(announceThrottled(e, "Go left", 0)).toBe(true);
    expect(announceThrottled(e, "Go left", 5000)).toBe(false);
    expect(e.textContent).toBe("Go left");
  });

  it("writes once for two changes within 2 seconds and keeps the latest", () => {
    const e = el();
    announceThrottled(e, "A", 0);
    expect(announceThrottled(e, "B", 500)).toBe(false);
    expect(announceThrottled(e, "C", 1999)).toBe(false);
    expect(e.textContent).toBe("A");
    expect(flushAnnouncement(e, 1999)).toBe(false);
    expect(flushAnnouncement(e, 2000)).toBe(true);
    expect(e.textContent).toBe("C");
  });

  it("writes a change after 2 seconds", () => {
    const e = el();
    announceThrottled(e, "A", 0);
    expect(announceThrottled(e, "B", 2000)).toBe(true);
    expect(e.textContent).toBe("B");
  });

  it("drops a pending text that equals what is shown", () => {
    const e = el();
    announceThrottled(e, "A", 0);
    announceThrottled(e, "B", 100);
    announceThrottled(e, "A", 200);
    expect(flushAnnouncement(e, 3000)).toBe(false);
    expect(e.textContent).toBe("A");
  });
});

describe("createLiveRegion", () => {
  it("makes a polite live region", () => {
    const attrs: Record<string, string> = {};
    const fake = { style: { cssText: "" }, id: "", setAttribute: (k: string, v: string) => (attrs[k] = v) };
    const doc = { createElement: () => fake } as unknown as Document;
    const r = createLiveRegion(doc, "live");
    expect(r).toBe(fake);
    expect(attrs["aria-live"]).toBe("polite");
    expect(fake.id).toBe("live");
  });
});
