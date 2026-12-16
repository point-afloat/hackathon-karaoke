import { randomInt } from "node:crypto";

const RESOLUTION = 2 ** 32;

// Unpredictable random numbers in [0, 1), for drawing briefs. Not the sim's seeded generator.
export function secureRandom(): number {
  return randomInt(0, RESOLUTION) / RESOLUTION;
}
