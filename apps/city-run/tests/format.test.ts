import fc from "fast-check";
import { describe, expect, it } from "vitest";

import { formatDistance, formatSpeed, formatTime } from "../src/format.js";

describe("format examples", () => {
  it("formats time as m:ss.t, flooring", () => {
    expect(formatTime(0)).toBe("0:00.0");
    expect(formatTime(61234)).toBe("1:01.2");
    expect(formatTime(59999)).toBe("0:59.9");
    expect(formatTime(600000)).toBe("10:00.0");
  });

  it("gives zero text for negative or non-finite time", () => {
    expect(formatTime(-5)).toBe("0:00.0");
    expect(formatTime(Number.NaN)).toBe("0:00.0");
    expect(formatTime(Infinity)).toBe("0:00.0");
  });

  it("formats distance as whole metres", () => {
    expect(formatDistance(1234.6)).toBe("1235 m");
    expect(formatDistance(-3)).toBe("0 m");
    expect(formatDistance(Number.NaN)).toBe("0 m");
  });

  it("formats speed as the rounded absolute value", () => {
    expect(formatSpeed(-12.4)).toBe("12 m/s");
    expect(formatSpeed(Infinity)).toBe("0 m/s");
  });
});

// Feature: city-run: formatTime never negative or NaN
// **Validates: Requirements 4.5, 5.1**
describe("format properties", () => {
  const anyDouble = fc.double({ noNaN: false });

  it("formatTime always matches m:ss.t with no NaN or minus", () => {
    fc.assert(
      fc.property(anyDouble, (x) => {
        const text = formatTime(x);
        expect(text).toMatch(/^\d+:\d{2}\.\d$/);
        expect(text).not.toContain("NaN");
        expect(text).not.toContain("-");
      }),
    );
  });

  it("formatDistance and formatSpeed never show NaN or a minus sign", () => {
    fc.assert(
      fc.property(anyDouble, (x) => {
        expect(formatDistance(x)).toMatch(/^\d+ m$/);
        expect(formatSpeed(x)).toMatch(/^\d+ m\/s$/);
      }),
    );
  });
});
