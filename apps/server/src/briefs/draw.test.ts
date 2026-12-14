import { describe, expect, it } from "vitest";
import { drawIngredients, secureRandom } from "./draw";
import { loadGenerator } from "./generator";

// A random source that walks through the values in turn.
const sequence = (values: number[]) => {
  let i = 0;
  return () => values[i++ % values.length]!;
};

describe("secureRandom", () => {
  it("stays in [0, 1) and is not constant", () => {
    const values = Array.from({ length: 500 }, secureRandom);
    expect(values.every((v) => v >= 0 && v < 1)).toBe(true);
    expect(new Set(values).size).toBeGreaterThan(450);
  });
});

describe("drawIngredients", () => {
  const data = loadGenerator();
  // a random source that walks through a fixed list of numbers, then repeats the last
  const walk = (...numbers: number[]) => {
    let i = 0;
    return () => numbers[Math.min(i++, numbers.length - 1)]!;
  };

  it("draws one of each, from the file", () => {
    const got = drawIngredients(secureRandom, data);
    expect(data.services).toContain(got.service);
    expect(data.items).toContain(got.item);
    expect(data.verbs).toContain(got.verb);
    expect(data.constraints.tech).toContain(got.tech);
    for (const a of got.absurd) expect(data.constraints.absurd).toContain(a);
  });

  it("draws the second absurd constraint again while it equals the first", () => {
    // absurd first = index 0, the second draw lands on 0 twice, then on 0.5
    const got = drawIngredients(walk(0, 0, 0, 0, 0.5, 0.1, 0.1, 0.1, 0.1), data);
    expect(got.absurd[0]).toBe(data.constraints.absurd[0]);
    expect(got.absurd[1]).toBe(data.constraints.absurd[Math.floor(0.5 * data.constraints.absurd.length)]);
    expect(got.absurd[1]).not.toBe(got.absurd[0]);
  });

  it("never gives two equal absurd constraints, and reaches every entry over many draws", () => {
    const seen = { services: new Set<string>(), items: new Set<string>(), verbs: new Set<string>(), tech: new Set<string>(), absurd: new Set<string>() };
    for (let i = 0; i < 4000; i++) {
      const got = drawIngredients(Math.random, data);
      expect(got.absurd[0]).not.toBe(got.absurd[1]);
      seen.services.add(got.service);
      seen.items.add(got.item);
      seen.verbs.add(got.verb);
      seen.tech.add(got.tech);
      got.absurd.forEach((a) => seen.absurd.add(a));
    }
    expect(seen.services.size).toBe(data.services.length);
    expect(seen.items.size).toBe(data.items.length);
    expect(seen.verbs.size).toBe(data.verbs.length);
    expect(seen.tech.size).toBe(data.constraints.tech.length);
    expect(seen.absurd.size).toBe(data.constraints.absurd.length);
  });

  it("works with exactly two absurd constraints", () => {
    const small = { ...data, constraints: { ...data.constraints, absurd: ["one", "two"] } };
    for (let i = 0; i < 50; i++) expect([...drawIngredients(Math.random, small).absurd].sort()).toEqual(["one", "two"]);
  });

  it("ends even when the random source always gives the same value", () => {
    const [a, b] = drawIngredients(() => 0, data).absurd;
    expect(a.toLowerCase()).not.toBe(b.toLowerCase());
  });
});
