import { describe, expect, it } from "vitest";
import { levelFor, MAX_LEVEL } from "./level";

describe("levelFor", () => {
  it.each([
    [0, 1],
    [7, 1],
    [8, 2],
    [24, 2],
    [25, 3],
    [400, 3],
  ])("gives level %s for %s refills", (refills, level) => {
    expect(levelFor(refills)).toBe(level);
  });

  it("treats a missing or negative count as 0, and never goes above the maximum", () => {
    expect(levelFor()).toBe(1);
    expect(levelFor(-5)).toBe(1);
    expect(levelFor(1_000_000)).toBe(MAX_LEVEL);
  });

  it("never goes down as the count rises", () => {
    let last = 1;
    for (let n = 0; n < 100; n++) {
      const level = levelFor(n);
      expect(level).toBeGreaterThanOrEqual(last);
      last = level;
    }
  });
});
