import { randomInt } from "node:crypto";
import type { GeneratorData } from "./generator";

const RESOLUTION = 2 ** 32;

// Unpredictable random numbers in [0, 1), for drawing briefs. Not the sim's seeded generator.
export function secureRandom(): number {
  return randomInt(0, RESOLUTION) / RESOLUTION;
}

const pick = <T>(list: readonly T[], random: () => number): T => list[Math.floor(random() * list.length)]!;

// What is drawn for a brief: the need (item and verb), the analogy (service) and the three constraints.
export type Ingredients = { service: string; item: string; verb: string; tech: string; absurd: [string, string] };

// One of each, and two different absurd constraints: the second is drawn again while it equals the first.
export function drawIngredients(random: () => number, data: GeneratorData): Ingredients {
  const first = pick(data.constraints.absurd, random);
  let second = pick(data.constraints.absurd, random);
  // a random source that keeps giving the same value must not loop for ever: after a few tries take the next different entry
  for (let tries = 0; second.toLowerCase() === first.toLowerCase(); tries++) {
    second = tries < 20 ? pick(data.constraints.absurd, random) : data.constraints.absurd.find((a) => a.toLowerCase() !== first.toLowerCase())!;
  }
  return {
    service: pick(data.services, random),
    item: pick(data.items, random),
    verb: pick(data.verbs, random),
    tech: pick(data.constraints.tech, random),
    absurd: [first, second],
  };
}
