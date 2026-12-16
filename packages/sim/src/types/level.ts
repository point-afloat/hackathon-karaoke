// Elves level up with the refills they finish. Index 0 is level 1.
export const LEVEL_THRESHOLDS = [0, 8, 25] as const;
export const MAX_LEVEL = LEVEL_THRESHOLDS.length;

// The level for a number of finished refills: 1 to 3, never going down.
export function levelFor(refills: number = 0): number {
  let level = 1;
  for (const [i, threshold] of LEVEL_THRESHOLDS.entries()) {
    if (refills >= threshold) level = i + 1;
  }
  return level;
}
