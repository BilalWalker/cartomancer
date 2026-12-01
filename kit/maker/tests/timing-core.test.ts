import { describe, expect, it } from "vitest";
import { decide, parseVitestJson, slowest } from "../scripts/timing-core";

const sample = JSON.stringify({
  testResults: [
    {
      name: "a.test.ts",
      assertionResults: [
        { fullName: "a fast", duration: 5 },
        { fullName: "a slow", duration: 999.5 },
      ],
    },
    {
      name: "b.test.ts",
      assertionResults: [
        { fullName: "b edge", duration: 1000 },
        { title: "b untimed" },
      ],
    },
  ],
});

describe("timing core", () => {
  it("parses every test with its duration", () => {
    const t = parseVitestJson("alone", sample);
    expect(t).toHaveLength(4);
    expect(t[2]).toEqual({ run: "alone", file: "b.test.ts", name: "b edge", durationMs: 1000 });
    expect(t[3]!.durationMs).toBe(0);
  });

  it("lists the slowest first and honours the count", () => {
    const s = slowest(parseVitestJson("alone", sample), 2);
    expect(s.map((x) => x.name)).toEqual(["b edge", "a slow"]);
  });

  it("fails at exactly 1000 ms and passes just under", () => {
    const all = parseVitestJson("alone", sample);
    const v = decide(all);
    expect(v.pass).toBe(false);
    expect(v.offenders.map((x) => x.name)).toEqual(["b edge"]);
    expect(decide(all.filter((x) => x.name !== "b edge")).pass).toBe(true);
  });

  it("fails on a slow test in any run", () => {
    const fast = parseVitestJson("alone", sample).filter((x) => x.durationMs < 1000);
    const slow = parseVitestJson("together-2", sample.replace("999.5", "1500"));
    expect(decide([...fast, ...slow]).offenders[0]!.run).toBe("together-2");
  });

  it("rejects output that does not fit with a plain message", () => {
    expect(() => parseVitestJson("alone", "not json")).toThrow(/not valid JSON/);
    expect(() => parseVitestJson("alone", "{}")).toThrow(/testResults/);
  });
});
