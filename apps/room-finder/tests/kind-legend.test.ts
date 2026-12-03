import type { PlaceData } from "@kit/index.js";
import fc from "fast-check";
import { describe, expect, it } from "vitest";

import { createChooserView, type ChooserDocument, type ChooserNode } from "../src/chooser/chooser-view.js";
import { renderKindLegend, kindVariableName, type LegendDocument, type LegendNode } from "../src/kind-legend.js";
import { ROOM_KINDS, kindFills, palette } from "../src/palette.js";
import { applyKindFills, kindVariables } from "../src/theme.js";
import { clinicLayout } from "../src/map/clinic-layout.js";
import * as voice from "../src/voice.js";

class FakeNode implements ChooserNode, LegendNode {
  textContent: string | null = "";
  hidden = false;
  id = "";
  className = "";
  value = "";
  type = "";
  htmlFor = "";
  attributes = new Map<string, string>();
  children: FakeNode[] = [];
  constructor(readonly tag: string) {}
  setAttribute(name: string, value: string): void {
    this.attributes.set(name, value);
  }
  append(...children: ChooserNode[]): void {
    this.children.push(...(children as FakeNode[]));
  }
  replaceChildren(...children: ChooserNode[]): void {
    this.children = children as FakeNode[];
  }
  addEventListener(): void {}
  find(tag: string): FakeNode[] {
    return [...(this.tag === tag ? [this] : []), ...this.children.flatMap((c) => c.find(tag))];
  }
}

const doc: ChooserDocument & LegendDocument = { createElement: (tag) => new FakeNode(tag) };

function optionTexts(rooms: readonly PlaceData[]): string[] {
  const container = new FakeNode("section");
  createChooserView({
    doc,
    container,
    liveRegion: { textContent: "" },
    kind: "destination",
    rooms,
    onChoose: () => {},
  });
  return container.find("button").map((b) => b.textContent ?? "");
}

describe("Kind_Legend", () => {
  const container = new FakeNode("div");
  renderKindLegend(doc, container);
  const items = container.find("li");

  it("lists the five kinds, each with its name as text", () => {
    expect(items.map((i) => i.attributes.get("data-kind"))).toEqual([...ROOM_KINDS]);
    items.forEach((item, index) => {
      const label = voice.kindLabel(ROOM_KINDS[index]!);
      expect(item.find("span").some((s) => s.textContent === label)).toBe(true);
      expect(label.toLowerCase()).toContain(ROOM_KINDS[index]!);
    });
  });

  it("sets one custom property per kind from the palette fills", () => {
    const set: Record<string, string> = {};
    applyKindFills({ style: { setProperty: (n, v) => void (set[n] = v) } });
    expect(set).toEqual(Object.fromEntries(ROOM_KINDS.map((k) => [`--kind-${k}`, kindFills[k]])));
  });

  it("marks each swatch decorative and takes its colour from the kind's palette variable", () => {
    const vars = kindVariables();
    items.forEach((item, index) => {
      const kind = ROOM_KINDS[index]!;
      const swatch = item.find("span").find((s) => s.className === "kind-swatch")!;
      expect(swatch.attributes.get("aria-hidden")).toBe("true");
      expect(swatch.textContent).toBe("");
      expect(swatch.attributes.get("style")).toContain(`var(${kindVariableName(kind)})`);
      expect(vars[kindVariableName(kind)]).toBe(kindFills[kind]);
    });
  });
});

describe("closed passage in the legend", () => {
  it("names the dark red bar of the plan in text, with its colour beside it", () => {
    const container = new FakeNode("div");
    renderKindLegend(doc, container);
    const key = container.children.find((c) => c.id === "closed-passage-key")!;
    expect(key).toBeDefined();
    expect(key.find("span").some((s) => s.textContent === voice.closedPassageLabel())).toBe(true);
    const bar = key.find("span").find((s) => s.className === "closed-passage-swatch")!;
    expect(bar.attributes.get("aria-hidden")).toBe("true");
    expect(bar.attributes.get("style")).toContain(palette.colors.blockedRoad!);
    // It is not a Room kind: the list of kinds still has five rows.
    expect(container.find("li")).toHaveLength(ROOM_KINDS.length);
  });

  it("is explained with the facts about the guide", () => {
    expect(voice.closedPassageLine()).toContain("closed passage");
    expect(voice.closedPassageLine()).toContain("go round it");
  });
});

describe("Chooser option text carries the Room kind", () => {
  it("every Room of the clinic has its kind word in its option text", () => {
    const rooms: PlaceData[] = clinicLayout.places.map((p) => ({ ...p, x: 0, y: 0 }));
    const texts = optionTexts(rooms);
    expect(texts).toHaveLength(rooms.length);
    texts.forEach((text, i) => {
      expect(text.toLowerCase(), text).toContain(rooms[i]!.category);
    });
  });

  /** Property 15. **Validates: Requirements 23.4** */
  it("Property 15: for any name and kind the option text contains the kind", () => {
    fc.assert(
      fc.property(fc.string({ maxLength: 12 }), fc.constantFrom(...ROOM_KINDS), (name, kind) => {
        const [text] = optionTexts([{ id: "r", name, category: kind, x: 0, y: 0 }]);
        return text!.startsWith(name) && text!.toLowerCase().includes(kind);
      }),
      { numRuns: 100 },
    );
  });
});
