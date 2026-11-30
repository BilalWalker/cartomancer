import { readdirSync, readFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

import { VOICE_PHRASES } from "../src/voice.js";

// Requirement 19.5: no source file other than voice.ts hard-codes a voice
// sentence. Like the clock isolation test, this reads the source text.

const SRC_DIR = join(dirname(fileURLToPath(import.meta.url)), "..", "src");

/** Sentences that used to be hard-coded and must not come back. */
const RETIRED_PHRASES: readonly string[] = [
  "You left the route. A new route was found.",
  "You have arrived",
  "Arrived at ",
];

function listFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...listFiles(full));
    else out.push(full);
  }
  return out;
}

/** Short labels, found only when they start a quoted or template string. */
const LABEL_LITERAL = /["'`](To|Time|Distance|Score|Distance left): /;

export function findPhrases(text: string, phrases: readonly string[]): string[] {
  return phrases.filter((phrase) => text.includes(phrase));
}

describe("voice isolation", () => {
  it("the scanner finds a phrase in a sample and none in a clean one", () => {
    expect(findPhrases('const a = "No way through.";', VOICE_PHRASES)).toEqual(["No way through."]);
    expect(findPhrases("const step = 1;", VOICE_PHRASES)).toEqual([]);
    expect(LABEL_LITERAL.test("const t = `Time: ${x}`;")).toBe(true);
    expect(LABEL_LITERAL.test("resultTime: document, hudDistance: 1")).toBe(false);
  });

  it("scans real source files", () => {
    expect(listFiles(SRC_DIR).length).toBeGreaterThan(10);
  });

  it("main.ts gives the engine the unit label from the voice layer", () => {
    const main = readFileSync(join(SRC_DIR, "main.ts"), "utf8");
    expect(main).toContain("new Engine({ distanceUnitLabel: DISTANCE_UNIT_LABEL })");
  });

  it("no source file other than voice.ts contains a voice sentence", () => {
    const offenders: string[] = [];
    for (const file of listFiles(SRC_DIR)) {
      const rel = relative(SRC_DIR, file).split("\\").join("/");
      if (rel === "voice.ts") continue;
      const text = readFileSync(file, "utf8");
      const found = findPhrases(text, [...VOICE_PHRASES, ...RETIRED_PHRASES]);
      if (LABEL_LITERAL.test(text)) found.push(LABEL_LITERAL.source);
      if (found.length > 0) offenders.push(`${rel}: ${found.join(" | ")}`);
    }
    expect(offenders).toEqual([]);
  });
});
