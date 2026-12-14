import { PER_ROW, ROWS, type Card } from "./card";

export const TIERS = ["ambo", "terno", "quaterna", "cinquina", "tombola"] as const;
export type Tier = (typeof TIERS)[number];

// How many marked numbers in one row make each tier; tombola is the whole card.
const ROW_NEEDED: Record<Exclude<Tier, "tombola">, number> = { ambo: 2, terno: 3, quaterna: 4, cinquina: 5 };

// For each tier the card reached: the 1-based number of the draw at which it got there.
export function reachedAt(card: Card, draws: readonly number[]): Partial<Record<Tier, number>> {
  const drawn = new Set<number>();
  const reached: Partial<Record<Tier, number>> = {};
  draws.forEach((number, index) => {
    drawn.add(number);
    const counts = card.map((row) => row.filter((n) => drawn.has(n)).length);
    const best = Math.max(...counts);
    for (const tier of TIERS) {
      if (reached[tier] !== undefined) continue;
      const done = tier === "tombola" ? counts.reduce((a, b) => a + b, 0) === ROWS * PER_ROW : best >= ROW_NEEDED[tier];
      if (done) reached[tier] = index + 1;
    }
  });
  return reached;
}

export type Award = { tier: Tier; userId: number; seq: number };

// The tiers nobody has won yet that some card has reached: each goes to the card that
// got there first, the lower id winning a tie.
export function decideAwards(cards: readonly { userId: number; card: Card }[], draws: readonly number[], awarded: ReadonlySet<Tier>): Award[] {
  const reaches = cards.map(({ userId, card }) => ({ userId, reached: reachedAt(card, draws) }));
  const awards: Award[] = [];
  for (const tier of TIERS) {
    if (awarded.has(tier)) continue;
    let best: Award | undefined;
    for (const { userId, reached } of reaches) {
      const seq = reached[tier];
      if (seq === undefined) continue;
      if (!best || seq < best.seq || (seq === best.seq && userId < best.userId)) best = { tier, userId, seq };
    }
    if (best) awards.push(best);
  }
  return awards;
}
