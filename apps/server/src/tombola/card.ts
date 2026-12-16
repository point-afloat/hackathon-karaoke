export const MAX_NUMBER = 90;
export const ROWS = 3;
export const PER_ROW = 5;

// A card: 3 rows of 5 distinct numbers from 1 to 90, each row sorted.
export type Card = number[][];

// `random` gives numbers in [0, 1); pass an unpredictable one in production.
export function makeCard(random: () => number): Card {
  const pool = Array.from({ length: MAX_NUMBER }, (_, i) => i + 1);
  const chosen: number[] = [];
  for (let i = 0; i < ROWS * PER_ROW; i++) chosen.push(...pool.splice(Math.floor(random() * pool.length), 1));
  return Array.from({ length: ROWS }, (_, r) => chosen.slice(r * PER_ROW, (r + 1) * PER_ROW).sort((a, b) => a - b));
}

export function isValidCard(value: unknown): value is Card {
  if (!Array.isArray(value) || value.length !== ROWS) return false;
  const all: number[] = [];
  for (const row of value) {
    if (!Array.isArray(row) || row.length !== PER_ROW) return false;
    for (const n of row) {
      if (!Number.isInteger(n) || n < 1 || n > MAX_NUMBER) return false;
      all.push(n);
    }
  }
  return new Set(all).size === all.length;
}
