import { describe, expect, it } from "vitest";
import { createVisibilityGate } from "../src/dom/visibility-gate";

class FakeObserver {
  static last: FakeObserver | undefined;
  observed: unknown[] = [];
  disconnected = false;
  constructor(private readonly cb: (entries: { intersectionRatio: number }[]) => void) {
    FakeObserver.last = this;
  }
  observe(el: unknown): void {
    this.observed.push(el);
  }
  disconnect(): void {
    this.disconnected = true;
  }
  emit(ratio: number): void {
    this.cb([{ intersectionRatio: ratio }]);
  }
}

class FakeDoc {
  visibilityState: "visible" | "hidden" = "visible";
  private handlers = new Set<() => void>();
  addEventListener(_type: string, h: () => void): void {
    this.handlers.add(h);
  }
  removeEventListener(_type: string, h: () => void): void {
    this.handlers.delete(h);
  }
  get count(): number {
    return this.handlers.size;
  }
  set(state: "visible" | "hidden"): void {
    this.visibilityState = state;
    for (const h of [...this.handlers]) h();
  }
}

function setup() {
  const doc = new FakeDoc();
  const el = {} as Element;
  const gate = createVisibilityGate(el, {
    observeIntersection: FakeObserver as unknown as typeof IntersectionObserver,
    doc: doc as unknown as Document,
  });
  const obs = FakeObserver.last!;
  return { doc, el, gate, obs };
}

describe("createVisibilityGate", () => {
  it("observes the element and starts hidden", () => {
    const { gate, obs, el } = setup();
    expect(obs.observed).toEqual([el]);
    expect(gate.isVisible()).toBe(false);
  });

  it("combines intersection and document visibility", () => {
    const { gate, obs, doc } = setup();
    obs.emit(0.5);
    expect(gate.isVisible()).toBe(true);
    doc.set("hidden");
    expect(gate.isVisible()).toBe(false);
    doc.set("visible");
    expect(gate.isVisible()).toBe(true);
    obs.emit(0);
    expect(gate.isVisible()).toBe(false);
  });

  it("is hidden when the tab is hidden even if intersecting", () => {
    const { gate, obs, doc } = setup();
    doc.visibilityState = "hidden";
    obs.emit(1);
    expect(gate.isVisible()).toBe(false);
  });

  it("fires onChange once per transition", () => {
    const { gate, obs, doc } = setup();
    const seen: boolean[] = [];
    gate.onChange((v) => seen.push(v));
    obs.emit(0.2);
    obs.emit(0.9);
    expect(seen).toEqual([true]);
    doc.set("hidden");
    doc.set("hidden");
    obs.emit(0);
    expect(seen).toEqual([true, false]);
    obs.emit(1);
    doc.set("visible");
    expect(seen).toEqual([true, false, true]);
  });

  it("unsubscribe stops one callback", () => {
    const { gate, obs } = setup();
    const a: boolean[] = [];
    const b: boolean[] = [];
    const off = gate.onChange((v) => a.push(v));
    gate.onChange((v) => b.push(v));
    off();
    obs.emit(1);
    expect(a).toEqual([]);
    expect(b).toEqual([true]);
  });

  it("destroy disconnects, unsubscribes and silences callbacks", () => {
    const { gate, obs, doc } = setup();
    const seen: boolean[] = [];
    gate.onChange((v) => seen.push(v));
    expect(doc.count).toBe(1);
    gate.destroy();
    expect(obs.disconnected).toBe(true);
    expect(doc.count).toBe(0);
    obs.emit(1);
    expect(seen).toEqual([]);
    expect(gate.isVisible()).toBe(false);
  });
});
