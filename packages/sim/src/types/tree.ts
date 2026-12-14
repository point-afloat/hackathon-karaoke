import type { UUID } from "node:crypto";

// The Christmas tree on the square: it shows the team's work. Commits are counted per worker and per
// 5-minute bin of the market's day (bin = minute of the day / 5, so 0 to 287), so a viewer can group them into
// time slots of any length. The order of the keys of `commits` is the order in which workers first committed.
export const TREE_BINS = 288;
export const MAX_ORNAMENTS = 24;

export type TreeState = {
  commits: Record<UUID, Record<number, number>>;
  // Who hung each ornament, oldest first; only the newest MAX_ORNAMENTS are kept.
  ornaments: UUID[];
};

export const EMPTY_TREE: TreeState = { commits: {}, ornaments: [] };

export const validBin = (bin: unknown): bin is number => typeof bin === "number" && Number.isInteger(bin) && bin >= 0 && bin < TREE_BINS;
