import { afterEach, describe, expect, it, vi } from "vitest";
import { CanvasAdapter } from "../../src/views/canvas-adapter";
import { mountFullMap, mountMinimap, mountTiltedView } from "../../src/views/mount";
import { isViewError } from "../../src/views/view-errors";
import { FakeCanvas, FakeDestinationEngine, FakeInputCanvas, makeStandIns } from "./helpers/stand-ins";

afterEach(() => {
  vi.restoreAllMocks();
});

describe("the createLayerCanvas service", () => {
  it("refuses a value that is not a function, like the other services", () => {
    const { services } = makeStandIns();
    const result = mountMinimap(new FakeCanvas(), new FakeDestinationEngine(), {
      services: { ...services, createLayerCanvas: 5 as never },
    });
    expect(isViewError(result)).toBe(true);
    if (isViewError(result)) expect(result.message).toContain("createLayerCanvas");
  });

  it("passes the given factory to the adapter, in each Mount_Function", () => {
    const spy = vi.spyOn(CanvasAdapter, "mount");
    const mounts = [
      (s: ReturnType<typeof makeStandIns>) =>
        mountMinimap(new FakeCanvas(), new FakeDestinationEngine(), { services: s.services }),
      (s: ReturnType<typeof makeStandIns>) =>
        mountFullMap(new FakeInputCanvas(), new FakeDestinationEngine(), { services: s.services }),
      (s: ReturnType<typeof makeStandIns>) =>
        mountTiltedView(new FakeCanvas(), new FakeDestinationEngine(), { services: s.services }),
    ];
    for (const mount of mounts) {
      const stand = makeStandIns();
      spy.mockClear();
      const handle = mount(stand);
      expect(isViewError(handle)).toBe(false);
      const options = spy.mock.calls[0]![1];
      const made = options?.createOffscreen?.(40, 30);
      expect(stand.layers.made).toHaveLength(1);
      expect(made).toBe(stand.layers.made[0]);
      expect([stand.layers.made[0]!.width, stand.layers.made[0]!.height]).toEqual([40, 30]);
      if (!isViewError(handle)) handle.destroy();
    }
  });

  it("touches no browser service in Node by default and gives the adapter no factory", () => {
    const spy = vi.spyOn(CanvasAdapter, "mount");
    const { services } = makeStandIns();
    const { createLayerCanvas: _unused, ...withoutFactory } = services;
    const handle = mountMinimap(new FakeCanvas(), new FakeDestinationEngine(), { services: withoutFactory });
    expect(isViewError(handle)).toBe(false);
    expect(spy.mock.calls[0]![1]).toBeUndefined();
    if (!isViewError(handle)) handle.destroy();
  });
});
