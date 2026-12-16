import { describe, expect, it } from "vitest";
import { STRIPES_INDEX } from "./draw.js";
import { STRIPES_LINE, SIGHTING_SECONDS, foundLine, stripesSighting } from "./sighting.js";

describe("the line for his being found", () => {
  const found = { foundBy: "w1", tick: 100 };
  it("names the finder, or says someone", () => {
    expect(foundLine(found, 100, 1, () => "Annika")).toBe("Annika found Waldo!");
    expect(foundLine(found, 101, 1)).toBe("Someone found Waldo!");
  });
  it("is held only for a recent find, and not at all when he has not been found", () => {
    expect(foundLine(found, 100 + SIGHTING_SECONDS - 1, 1)).toBeDefined();
    expect(foundLine(found, 100 + SIGHTING_SECONDS, 1)).toBeUndefined();
    expect(foundLine(undefined, 100, 1)).toBeUndefined();
  });
});

describe("the sighting of the man in the striped hat", () => {
  it("is announced once he is in the picture, and only once", () => {
    expect(stripesSighting(false, STRIPES_INDEX)).toBeUndefined();
    expect(stripesSighting(false, STRIPES_INDEX + 1)).toBe(STRIPES_LINE);
    expect(stripesSighting(true, 60)).toBeUndefined();
  });
  it("uses the agreed line", () => {
    expect(STRIPES_LINE).toBe("Someone in a striped hat has been spotted on the plaza");
  });
});
