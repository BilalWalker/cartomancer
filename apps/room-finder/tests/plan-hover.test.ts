// Hover on the plan: over a Room the pointer is a hand and the Room is named
// under the plan. Asking what is under the mouse never chooses anything.
import { asImageHandle } from "@kit/index.js";
import type { FullMapSelection, ImageEntry, mountFullMap } from "@kit/index.js";
import { describe, expect, it } from "vitest";

import { mountFloorView } from "../src/floor-view.js";
import { wirePlanHover } from "../src/plan-hover.js";
import type { HoverEvent } from "../src/plan-hover.js";
import * as voice from "../src/voice.js";

const rooms = [
  { id: "exam-3", name: "Exam Room 3", category: "exam" },
  { id: "pharmacy", name: "Pharmacy", category: "service" },
];

function hoverSetup() {
  const handlers = new Map<string, (event: HoverEvent) => void>();
  const canvas = {
    style: { cursor: "" },
    addEventListener: (type: string, handler: (event: HoverEvent) => void) => void handlers.set(type, handler),
  };
  const line = { textContent: "" as string | null };
  const asked: Array<[number, number]> = [];
  wirePlanHover({
    canvas,
    line,
    rooms,
    placeAt: (x, y) => {
      asked.push([x, y]);
      return x < 100 ? "exam-3" : x < 200 ? "pharmacy" : undefined;
    },
  });
  const move = (x: number, pointerType = "mouse") => handlers.get("pointermove")!({ pointerType, offsetX: x, offsetY: 5 });
  return { canvas, line, asked, move, leave: () => handlers.get("pointerleave")!({}) };
}

describe("hover on the plan", () => {
  it("names the Room under the mouse and shows a hand", () => {
    const s = hoverSetup();
    s.move(50);
    expect(s.canvas.style.cursor).toBe("pointer");
    expect(s.line.textContent).toBe(voice.hoverLine("Exam Room 3", "Exam room"));
    s.move(150);
    expect(s.line.textContent).toBe(voice.hoverLine("Pharmacy", "Service point"));
  });

  it("clears the line and the hand over bare floor and when the mouse leaves", () => {
    const s = hoverSetup();
    s.move(50);
    s.move(300);
    expect(s.canvas.style.cursor).toBe("");
    expect(s.line.textContent).toBe("");
    s.move(50);
    s.leave();
    expect(s.canvas.style.cursor).toBe("");
    expect(s.line.textContent).toBe("");
  });

  it("does not follow a touch or a pen", () => {
    const s = hoverSetup();
    s.move(50, "touch");
    s.move(50, "pen");
    expect(s.asked).toEqual([]);
    expect(s.line.textContent).toBe("");
  });
});

describe("asking the view what is under a point", () => {
  const pictureEntry: ImageEntry = { image: asImageHandle({ id: "p" }), width: 1200, height: 900 };

  async function viewSetup() {
    const selected: FullMapSelection[] = [];
    let deliver: (selection: FullMapSelection) => void = () => {};
    const mount = ((_canvas: unknown, _engine: unknown, options: Record<string, unknown>) => {
      deliver = options["onSelect"] as typeof deliver;
      return {
        fit: () => undefined,
        resize: () => undefined,
        // As the kit does: the selection is handed to onSelect and returned.
        select: (point: { x: number; y: number }) => {
          if (point.x < 0) return { message: "outside" };
          const selection: FullMapSelection =
            point.x < 100 ? { kind: "place", placeId: "exam-3" } : { kind: "point", point };
          deliver(selection);
          return { selection, handled: true };
        },
      };
    }) as unknown as typeof mountFullMap;
    const floorView = await mountFloorView({
      engine: {} as never,
      canvas: {} as HTMLCanvasElement,
      liveRegion: {} as HTMLElement,
      loadPicture: () => Promise.resolve(pictureEntry),
      show: () => undefined,
      watchResize: () => undefined,
      onSelect: (selection) => selected.push(selection),
      mount,
    });
    return { floorView, selected, click: (selection: FullMapSelection) => deliver(selection) };
  }

  it("gives the Room id and chooses nothing", async () => {
    const s = await viewSetup();
    expect(s.floorView.placeAt(50, 5)).toBe("exam-3");
    expect(s.floorView.placeAt(150, 5)).toBeUndefined();
    expect(s.floorView.placeAt(-1, 5)).toBeUndefined();
    expect(s.selected).toEqual([]);
  });

  it("still passes a real click on to the page afterwards", async () => {
    const s = await viewSetup();
    s.floorView.placeAt(50, 5);
    s.click({ kind: "place", placeId: "pharmacy" });
    expect(s.selected).toEqual([{ kind: "place", placeId: "pharmacy" }]);
  });
});
