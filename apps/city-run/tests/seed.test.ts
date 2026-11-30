import { describe, expect, it } from "vitest";
import { seedFromQuery } from "../src/seed.js";

describe("seedFromQuery", () => {
  it("reads ?seed=N", () => {
    expect(seedFromQuery("?seed=42", 7)).toBe(42);
    expect(seedFromQuery("?a=1&seed=0", 7)).toBe(0);
  });

  it("uses the fallback when the seed is missing or bad", () => {
    expect(seedFromQuery("", 7)).toBe(7);
    expect(seedFromQuery("?seed=abc", 7)).toBe(7);
    expect(seedFromQuery("?seed=-3", 7)).toBe(7);
    expect(seedFromQuery("?seed=99999999999", 7)).toBe(7);
    expect(seedFromQuery("?seed=2147483647", 7)).toBe(7);
  });
});
