// The `playerMarker` option (Requirement 11.3 and 11.5 of City Run): default,
// both values, a ViewError for any other value, and the three Mount_Functions
// and the three Views taking it.

import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { FullMap } from "../../src/views/full-map.js";
import { Minimap } from "../../src/views/minimap.js";
import { mountFullMap, mountMinimap, mountTiltedView } from "../../src/views/mount.js";
import { TiltedView } from "../../src/views/tilted-view.js";
import { isViewError } from "../../src/views/view-errors.js";
import { FakeDestinationEngine, FakeInputCanvas, makeStandIns } from "./helpers/stand-ins.js";
import { smallTown } from "./helpers/small-town.js";

type Mounter = (canvas: unknown, engine: unknown, options: unknown) => unknown;

const MOUNTERS: Array<{ name: string; mount: Mounter }> = [
  { name: "mountMinimap", mount: mountMinimap as Mounter },
  { name: "mountFullMap", mount: mountFullMap as Mounter },
  { name: "mountTiltedView", mount: mountTiltedView as Mounter },
];

function mountWith(mount: Mounter, extra: object): unknown {
  const stand = makeStandIns();
  return mount(new FakeInputCanvas(), new FakeDestinationEngine(), { services: stand.services, ...extra });
}

describe.each(MOUNTERS)("$name: playerMarker option", ({ mount }) => {
  it("mounts with no playerMarker, with arrow and with vehicle", () => {
    for (const extra of [{}, { playerMarker: "arrow" }, { playerMarker: "vehicle" }]) {
      const result = mountWith(mount, extra);
      expect(isViewError(result)).toBe(false);
      (result as { destroy(): void }).destroy();
    }
  });

  it("refuses an unknown value with a plain message that names the option and the values", () => {
    const result = mountWith(mount, { playerMarker: "boat" });
    expect(isViewError(result)).toBe(true);
    if (!isViewError(result)) return;
    expect(result.field).toBe("playerMarker");
    expect(result.message).toContain("playerMarker");
    expect(result.message).toContain('"arrow"');
    expect(result.message).toContain('"vehicle"');
  });

  it("refuses any value other than arrow and vehicle, and mounts nothing", () => {
    // **Validates: Requirements 11.5**
    fc.assert(
      fc.property(
        fc.anything().filter((value) => value !== "arrow" && value !== "vehicle" && value !== undefined),
        (value) => {
          const stand = makeStandIns();
          const canvas = new FakeInputCanvas();
          const result = mount(canvas, new FakeDestinationEngine(), {
            services: stand.services,
            playerMarker: value,
          });
          expect(isViewError(result)).toBe(true);
          if (!isViewError(result)) return;
          expect(result.field).toBe("playerMarker");
          expect(result.message).toContain('"arrow"');
          expect(result.message).toContain('"vehicle"');
          expect(stand.scheduler.requested).toBe(0);
          expect(stand.observers.created).toBe(0);
          expect(canvas.listenerAdds).toBe(0);
        },
      ),
      { numRuns: 100 },
    );
  });
});

describe("the views take playerMarker", () => {
  const map = smallTown();
  const builders: Array<{ name: string; build: (marker?: unknown) => unknown }> = [
    { name: "Minimap", build: (playerMarker) => Minimap.create(map, { playerMarker } as never) },
    { name: "FullMap", build: (playerMarker) => FullMap.create(map, { playerMarker } as never) },
    { name: "TiltedView", build: (playerMarker) => TiltedView.create(map, { playerMarker } as never) },
  ];

  it.each(builders)("$name defaults to arrow and keeps arrow or vehicle", ({ build }) => {
    const read = (view: unknown): unknown => (view as { getPlayerMarker(): string }).getPlayerMarker();
    expect(read(build())).toBe("arrow");
    expect(read(build("arrow"))).toBe("arrow");
    expect(read(build("vehicle"))).toBe("vehicle");
  });

  it.each(builders)("$name refuses another value", ({ build }) => {
    const result = build("boat");
    expect(isViewError(result)).toBe(true);
    if (isViewError(result)) expect(result.field).toBe("playerMarker");
  });
});
