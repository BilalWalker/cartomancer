import { describe, expect, it } from "vitest";

import { ROWS_PER_CALL, showRows } from "../src/ui/problems-panel.js";

// A map opened from a file can have tens of thousands of Problems (30,000
// roads that cross, say). The list once took them all as the arguments of
// one call, and the page stopped with "Maximum call stack size exceeded".

/** A list that, like a browser, refuses a call with too many arguments. */
function strictList(limit: number) {
  const shown: unknown[] = [];
  const calls: number[] = [];
  const take = (rows: unknown[]): void => {
    if (rows.length > limit) throw new RangeError("Maximum call stack size exceeded");
    calls.push(rows.length);
    shown.push(...rows);
  };
  return {
    shown,
    calls,
    replaceChildren: (...rows: unknown[]): void => {
      shown.length = 0;
      take(rows);
    },
    append: (...rows: unknown[]): void => take(rows),
  };
}

describe("showRows", () => {
  it("shows 150,000 rows in order, a few thousand for each call", () => {
    const rows = Array.from({ length: 150_000 }, (_, i) => ({ i }));
    const list = strictList(ROWS_PER_CALL);
    list.shown.push("old row");
    showRows(list, rows);
    expect(list.shown).toHaveLength(rows.length);
    expect(list.shown[0]).toBe(rows[0]);
    expect(list.shown[149_999]).toBe(rows[149_999]);
    expect(list.shown.every((row, index) => row === rows[index])).toBe(true);
    expect(Math.max(...list.calls)).toBeLessThanOrEqual(ROWS_PER_CALL);
  });

  it("swaps a short list in one call, and an empty one clears it", () => {
    const list = strictList(ROWS_PER_CALL);
    showRows(list, ["a", "b"]);
    expect(list.calls).toEqual([2]);
    showRows(list, []);
    expect(list.shown).toEqual([]);
    showRows(list, Array.from({ length: ROWS_PER_CALL }, (_, i) => i));
    expect(list.calls.at(-1)).toBe(ROWS_PER_CALL);
    expect(list.shown).toHaveLength(ROWS_PER_CALL);
  });

  it("one row over goes in a second call", () => {
    const list = strictList(ROWS_PER_CALL);
    showRows(list, Array.from({ length: ROWS_PER_CALL + 1 }, (_, i) => i));
    expect(list.calls).toEqual([ROWS_PER_CALL, 1]);
    expect(list.shown.at(-1)).toBe(ROWS_PER_CALL);
  });
});
