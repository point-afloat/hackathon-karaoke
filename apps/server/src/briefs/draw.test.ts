import { describe, expect, it } from "vitest";
import { secureRandom } from "./draw";

describe("secureRandom", () => {
  it("stays in [0, 1) and is not constant", () => {
    const values = Array.from({ length: 500 }, secureRandom);
    expect(values.every((v) => v >= 0 && v < 1)).toBe(true);
    expect(new Set(values).size).toBeGreaterThan(450);
  });
});
