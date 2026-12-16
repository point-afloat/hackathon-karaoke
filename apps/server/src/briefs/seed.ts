import { createHash } from "node:crypto";
import type { PoolBrief } from "./pool";

// A random source from a text: the same text always gives the same numbers in [0, 1) (mulberry32 on a SHA-256 of the text).
export function seededRandom(seed: string): () => number {
  let a = createHash("sha256").update(seed).digest().readUInt32BE(0);
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// A shuffled copy (Fisher-Yates) from a random source.
export function shuffled<T>(list: readonly T[], random: () => number): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

// What the other players hold: a brief and a constraint of a player may not be one of these while any other is free.
export type Held = { briefIds: ReadonlySet<string>; constraints: ReadonlySet<string> };
export type Pair = { brief: PoolBrief; constraint: string };

// The brief and the constraint of one draw of one player: the first of a seeded shuffle that nobody else holds and that the player
// does not give up (`avoid`, on a re-roll). When everything is held (more players than entries) the first not avoided entry is used.
export function drawPair(
  pool: { briefs: readonly PoolBrief[]; constraints: readonly string[] },
  held: Held,
  seed: string,
  userId: number,
  roll: number,
  avoid?: { briefId: string; constraint: string },
): Pair {
  const first = <T>(list: readonly T[], key: (item: T) => string, taken: ReadonlySet<string>, notThis: string | undefined, part: string): T => {
    const order = shuffled(list, seededRandom(`${seed}|${userId}|${roll}|${part}`));
    const allowed = order.filter((item) => key(item) !== notThis);
    const candidates = allowed.length > 0 ? allowed : order;
    return candidates.find((item) => !taken.has(key(item))) ?? candidates[0]!;
  };
  return {
    brief: first(pool.briefs, (b) => b.id, held.briefIds, avoid?.briefId, "brief"),
    constraint: first(pool.constraints, (c) => c, held.constraints, avoid?.constraint, "constraint"),
  };
}
