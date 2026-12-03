import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import * as voice from "../src/voice.js";
import { WIRED_TOOLS } from "../src/keys.js";
import type { HintCode } from "../src/model/tool-machine.js";
import type { Problem, ProblemCode } from "../src/model/types.js";

const srcRoot = fileURLToPath(new URL("../src", import.meta.url));

const allCodes: ProblemCode[] = [
  "kit-error",
  "blocked-road",
  "cut-off-place",
  "far-place",
  "no-road",
  "loose-node",
  "crossing",
  "same-name",
];

function sample(code: ProblemCode): Problem {
  return {
    code,
    item: { type: "road", id: "r7" },
    at: { x: 0, y: 0 },
    params: { message: "Kit says so.", name: "Bank", fromName: "Bank", toName: "Clinic", distance: 42, otherRoadId: "r8" },
  };
}

describe("voice", () => {
  it("has a one-line hint for every wired tool, and they differ", () => {
    for (const tool of WIRED_TOOLS) {
      const text = voice.toolHints[tool];
      expect(text.length, tool).toBeGreaterThan(0);
      expect(text, tool).not.toContain("\n");
    }
    const texts = WIRED_TOOLS.map((tool) => voice.toolHints[tool]);
    expect(new Set(texts).size).toBe(texts.length);
    expect(voice.toolHints.road).toBe("Click to add points. Click the last point again, double click, press Enter or pick another tool to finish. Escape cancels.");
  });

  it("gives the Building tool a hint that fits a style and a design alike", () => {
    expect(voice.toolHints.building).not.toContain("Buildings list");
    expect(voice.toolHints.building).toContain(voice.pageText.openDesigner);
  });

  it("has a sentence for every Problem code", () => {
    expect([...voice.problemCodes].sort()).toEqual([...allCodes].sort());
    for (const code of allCodes) {
      const text = voice.problem(sample(code));
      expect(text.length, code).toBeGreaterThan(10);
      expect(text, code).not.toContain("undefined");
      expect(voice.problemKindLabels[code], code).not.toBe("");
    }
  });

  it("keeps the kit's own message inside a kit-error sentence", () => {
    expect(voice.problem(sample("kit-error"))).toContain("Kit says so.");
    expect(voice.problem(sample("blocked-road"))).toContain("r7");
  });

  it("keeps a blocked-road row short, says where it is, and moves the kit's sentence to the detail", () => {
    const p: Problem = {
      code: "blocked-road",
      item: { type: "road", id: "r1" },
      at: { x: 120.4, y: 80 },
      params: { message: 'Road "r1" meets the blocked area "a1" (wall), so this road is left out of routing.', areaId: "a1" },
    };
    const text = voice.problem(p);
    expect(text).toContain("near 120, 80");
    expect(text).not.toContain("left out of routing");
    expect(text.length).toBeLessThan(110);
    expect(voice.problemDetail(p)).toContain("left out of routing");
    expect(voice.problemDetail(sample("loose-node"))).toBe("");
  });

  it("says where a loose point and a crossing are", () => {
    const at = { x: 5, y: 9 };
    expect(voice.problem({ ...sample("loose-node"), at })).toContain("near 5, 9");
    expect(voice.problem({ ...sample("crossing"), at })).toContain("near 5, 9");
  });

  it("words every tool-machine hint and edit error", () => {
    const hints: HintCode[] = [
      "doubled-point",
      "overlap",
      "outside-area",
      "road-needs-two-points",
      "bad-number",
      "name-empty",
      "name-long",
      "category-empty",
      "category-long",
    ];
    for (const code of hints) expect(voice.hint(code).length, code).toBeGreaterThan(10);
    expect(voice.editError("bad-number").length).toBeGreaterThan(10);
  });

  it("words the import notes and errors", () => {
    expect(voice.importNotes.unknownField("file", "colour")).toContain("colour");
    expect(voice.importNotes.unknownField("roads", "lanes")).toContain("lanes");
    expect(voice.importNotes.sizeRaised(4200, 900)).toContain("4200");
    expect(voice.importErrors.tooLarge).toContain("20 MB");
  });

  it("counts problems in words", () => {
    expect(voice.problemCount(0)).toBe(voice.noProblems);
    expect(voice.problemCount(1)).toContain("1 problem");
    expect(voice.problemCount(3)).toContain("3 problems");
  });

  it("writes a snippet that loads the named file with Engine.loadMap", () => {
    const text = voice.snippet("town.map.json");
    expect(text).toContain("town.map.json");
    expect(text).toContain("engine.loadMap(");
  });
});

// --- source scan: no other file hard-codes a sentence -------------------------

function listTs(dir: string): string[] {
  const found: string[] = [];
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) found.push(...listTs(full));
    else if (name.endsWith(".ts")) found.push(full);
  }
  return found;
}

/** Every string literal of a TypeScript text, with comments skipped. */
export function stringLiterals(text: string): string[] {
  const found: string[] = [];
  let i = 0;
  while (i < text.length) {
    const c = text[i]!;
    const next = text[i + 1];
    if (c === "/" && next === "/") {
      while (i < text.length && text[i] !== "\n") i++;
    } else if (c === "/" && next === "*") {
      const end = text.indexOf("*/", i + 2);
      i = end === -1 ? text.length : end + 2;
    } else if (c === '"' || c === "'" || c === "`") {
      let value = "";
      i++;
      while (i < text.length && text[i] !== c) {
        if (text[i] === "\\") {
          value += text[i + 1] ?? "";
          i += 2;
        } else {
          value += text[i];
          i++;
        }
      }
      i++;
      found.push(value);
    } else {
      i++;
    }
  }
  return found;
}

/** A literal that reads like text for a person: two or more words with a lower-case letter. */
export function looksLikeSentence(literal: string): boolean {
  if (/^[./@]/.test(literal) || /^[\w./@-]+$/.test(literal)) return false;
  const words = literal.trim().split(/\s+/).filter((w) => /[A-Za-z]{2}/.test(w));
  return words.length >= 2 && /[a-z]/.test(literal);
}

describe("voice scan", () => {
  it("recognises sentences and leaves identifiers alone", () => {
    expect(looksLikeSentence("This is not text.")).toBe(true);
    expect(looksLikeSentence("Select tool")).toBe(true);
    expect(looksLikeSentence("kit-error")).toBe(false);
    expect(looksLikeSentence("Ctrl+Shift+Z")).toBe(false);
    expect(looksLikeSentence("@kit/index.js")).toBe(false);
    expect(stringLiterals('const a = "x y"; // "no words here"\nconst b = `t ${1} u`;')).toEqual(["x y", "t ${1} u"]);
  });

  it("finds no sentence in any source file but voice, keys and palette", () => {
    const allowed = new Set(["voice.ts", "keys.ts", "palette.ts"]);
    const offences: string[] = [];
    for (const file of listTs(srcRoot)) {
      const rel = relative(srcRoot, file).split("\\").join("/");
      if (allowed.has(rel)) continue;
      for (const literal of stringLiterals(readFileSync(file, "utf8"))) {
        if (looksLikeSentence(literal)) offences.push(`${rel}: ${literal}`);
      }
    }
    expect(offences).toEqual([]);
  });
});
