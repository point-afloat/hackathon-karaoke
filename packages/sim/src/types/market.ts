import type { SimState } from "./simstate";

// Whether the market is open, and what the opening has done so far. A state without this record is an open market
// (a day recorded before the market could wait, or a start that does not wait).
export type MarketState = {
  open: boolean;
  // How many stalls the opening rule has opened. Stalls added by hand are not counted, so they never confuse the rule.
  opened: number;
  // Tasks the team has finished, one of the two kinds of activity that open stalls.
  tasksDone: number;
  // Whether the first stall has been released. The market opens first (visitors come, every stall is still closed) and the first
  // stall is released later (an `open_first_stall` input). Missing means released: a day recorded before the two were apart.
  started?: boolean;
  // The tick the market opened in; the fallback of the first stall is counted from it. Missing in days recorded before it.
  openedTick?: number;
};

export const CLOSED_MARKET: MarketState = { open: false, opened: 0, tasksDone: 0, started: false };

// The scene has six stall slots; no more stalls are opened by the rule.
export const STALL_SLOTS_MAX = 6;

// A stall opens when the team's activity (commits on the tree plus finished tasks) reaches the next number.
export const DEFAULT_STALL_THRESHOLDS: readonly number[] = [5, 15, 30, 50, 80];

export type MarketRules = { stallThresholds: readonly number[] };
export const DEFAULT_RULES: MarketRules = { stallThresholds: DEFAULT_STALL_THRESHOLDS };

export const commitsOf = (state: SimState): number =>
  Object.values(state.tree?.commits ?? {}).reduce((sum, bins) => sum + Object.values(bins).reduce((a, n) => a + n, 0), 0);

export const activityOf = (state: SimState): number => commitsOf(state) + (state.market?.tasksDone ?? 0);

// How many stalls the rule wants open now: none while closed or before the first stall is released, one when it is, one more for each threshold reached.
export function stallsWanted(state: SimState, rules: MarketRules = DEFAULT_RULES): number {
  if (!state.market?.open || state.market.started === false) return 0;
  const activity = activityOf(state);
  return Math.min(STALL_SLOTS_MAX, 1 + rules.stallThresholds.filter((t) => activity >= t).length);
}

// A visit that is called on its own (the test control) lasts this many ticks (about 15 s in, 60 s calling, 15 s out at one tick a second).
// In the opening she stays until the market opens, and then leaves after BEFANA_LEAVE_TICKS.
export const BEFANA_TICKS = 90;
export const BEFANA_LEAVE_TICKS = 8; // her walk out of the picture
