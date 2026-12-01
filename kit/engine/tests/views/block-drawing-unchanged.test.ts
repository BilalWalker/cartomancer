/// <reference types="vite/client" />
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { recordTiltedScenario, tiltedScenarioNames, type TiltedRecording } from "./helpers/tilted-recordings.js";

// The stored recordings were written from tilted-view.ts before Block_Drawing
// was extracted (see helpers/record-tilted-fixtures.ts).
const stored = import.meta.glob("./fixtures/recordings/*.json", {
  query: "?raw",
  import: "default",
  eager: true,
}) as Record<string, string>;

function storedRecording(name: string): TiltedRecording {
  const text = stored[`./fixtures/recordings/${name}.json`];
  if (text === undefined) throw new Error(`no stored recording for ${name}`);
  return JSON.parse(text) as TiltedRecording;
}

describe("Block_Drawing extraction leaves the Tilted_View unchanged", () => {
  it("has a stored recording for every scenario", () => {
    const names = tiltedScenarioNames();
    expect(names.length).toBeGreaterThan(0);
    expect(Object.keys(stored).length).toBe(names.length);
    for (const name of names) expect(() => storedRecording(name)).not.toThrow();
  });

  // Feature: city-buildings, Property 23: With every detail option off, the Tilted_View's drawing calls are unchanged
  it("Property 23: recorded calls and notices equal the stored recordings", () => {
    // **Validates: Requirements 3.7, 7.2**
    const names = tiltedScenarioNames();
    fc.assert(
      fc.property(fc.constantFrom(...names), (name) => {
        const now = recordTiltedScenario(name);
        const before = storedRecording(name);
        expect(now.drew).toBe(before.drew);
        expect(now.notices).toEqual(before.notices);
        expect(now.calls).toEqual(before.calls);
      }),
      { numRuns: 100 },
    );
  });
});
