// One button zooms in on the visitor and stays with them; the other fits the
// plan again. Both say what they did, and a refusal of the view is said too.
import { describe, expect, it } from "vitest";

import type { ControlNode } from "../src/control-dom.js";
import { FOLLOW_SPAN_M, wireViewControls } from "../src/view-controls.js";
import * as voice from "../src/voice.js";

class FakeNode {
  textContent: string | null = "";
  hidden = false;
  id = "";
  className = "";
  type = "";
  children: FakeNode[] = [];
  handlers = new Map<string, () => void>();
  constructor(readonly tag: string) {}
  setAttribute(): void {}
  append(...children: ControlNode[]): void {
    this.children.push(...(children as unknown as FakeNode[]));
  }
  addEventListener(type: string, handler: () => void): void {
    this.handlers.set(type, handler);
  }
  click(): void {
    this.handlers.get("click")?.();
  }
}

function setup(options: { zoom?: number; followError?: string; noView?: boolean } = {}) {
  const calls: string[] = [];
  const view = {
    getView: () => ({ rotationDegrees: 0, zoom: options.zoom ?? 10 }),
    zoomAt: (anchor: { x: number; y: number }, factor: number) => {
      calls.push(`zoomAt ${anchor.x},${anchor.y} x${factor.toFixed(2)}`);
      return undefined;
    },
    fit: () => {
      calls.push("fit");
      return undefined;
    },
    follow: () => {
      calls.push("follow");
      return options.followError === undefined ? undefined : { message: options.followError };
    },
  };
  const container = new FakeNode("section");
  const liveRegion = { textContent: "" as string | null };
  const controls = wireViewControls({
    doc: { createElement: (tag) => new FakeNode(tag) as unknown as ControlNode },
    container: container as unknown as ControlNode,
    handle: () => (options.noView === true ? undefined : view),
    canvasSize: () => ({ width: 750, height: 560 }),
    liveRegion,
  });
  return {
    calls,
    liveRegion,
    container,
    follow: controls.follow as unknown as FakeNode,
    wholeFloor: controls.wholeFloor as unknown as FakeNode,
  };
}

describe("view controls", () => {
  it("are two real buttons with the voice labels, in one row", () => {
    const s = setup();
    expect(s.follow.tag).toBe("button");
    expect(s.follow.type).toBe("button");
    expect(s.follow.textContent).toBe(voice.followLabel());
    expect(s.wholeFloor.textContent).toBe(voice.wholeFloorLabel());
    expect(s.container.children[0]!.id).toBe("view-controls");
    expect(s.container.children[0]!.children).toEqual([s.follow, s.wholeFloor]);
  });

  it("the first zooms in about the middle so that 25 m are across, then follows, and says so", () => {
    const s = setup({ zoom: 10 });
    s.follow.click();
    // 750 pixels over 25 m is 30 pixels a metre: three times the zoom of 10.
    expect(750 / FOLLOW_SPAN_M).toBe(30);
    expect(s.calls).toEqual(["zoomAt 375,280 x3.00", "follow"]);
    expect(s.liveRegion.textContent).toBe(voice.followStarted());
  });

  it("the first never zooms out", () => {
    const s = setup({ zoom: 40 });
    s.follow.click();
    expect(s.calls).toEqual(["follow"]);
  });

  it("the second fits the plan and says so", () => {
    const s = setup();
    s.wholeFloor.click();
    expect(s.calls).toEqual(["fit"]);
    expect(s.liveRegion.textContent).toBe(voice.wholeFloorShown());
  });

  it("says a refusal of the view in plain words", () => {
    const s = setup({ followError: "The view is not ready." });
    s.follow.click();
    expect(s.liveRegion.textContent).toBe(voice.viewNotice("The view is not ready."));
  });

  it("does nothing while there is no view", () => {
    const s = setup({ noView: true });
    s.follow.click();
    s.wholeFloor.click();
    expect(s.calls).toEqual([]);
    expect(s.liveRegion.textContent).toBe("");
  });
});
