import type { SimTask } from "../../types/simtask";
import type { Stall } from "../../types/stall";
import { DECORATION_BONUS } from "../../types/taskKinds";

// How well the market is serving, and how that draws visitors. First guesses; this
// is the one place to tune them.
export const STOCK_WEIGHT = 0.7;
export const WAITING_WEIGHT = 0.3;
export const MIN_VISITORS = 5; // the market never empties: it stays cozy
export const MAX_VISITORS = 60;
export const PULL = 0.2; // the share of the gap closed in a step
export const MAX_STEP = 1;
// The crowd moves one step every this many ticks (a tick is about a second), so the
// market grows over hours, not minutes.
export const STEP_EVERY_TICKS = 120;

// 0 to 1: how full the stalls are, and how few refills are waiting for an elf.
export function serviceScore(stalls: Stall[], tasks: SimTask[], decorations = 0): number {
  if (stalls.length === 0) return 0.5;
  const stock =
    stalls.reduce((sum, s) => sum + (s.maxStock > 0 ? Math.min(Math.max(s.stock / s.maxStock, 0), 1) : 0), 0) /
    stalls.length;
  const waiting = tasks.filter((t) => t.type === "refill" && !t.assignee).length;
  const waitingShare = Math.min(waiting / stalls.length, 1);
  const base = STOCK_WEIGHT * stock + WAITING_WEIGHT * (1 - waitingShare);
  return Math.min(1, base + DECORATION_BONUS * decorations); // each decoration adds a little
}

export function targetVisitors(score: number): number {
  const clamped = Math.min(Math.max(score, 0), 1);
  return MIN_VISITORS + Math.round((MAX_VISITORS - MIN_VISITORS) * clamped);
}

// One step of drift towards the target, taken only every STEP_EVERY_TICKS ticks: a fifth
// of the gap rounded up, at least 1 and at most MAX_STEP, never past the target.
export function visitorStep(visitors: number, target: number, tick = 0): number {
  if (tick % STEP_EVERY_TICKS !== 0) return 0;
  const gap = target - visitors;
  if (gap === 0) return 0;
  const size = Math.min(MAX_STEP, Math.max(1, Math.ceil(Math.abs(gap) * PULL)), Math.abs(gap));
  return Math.sign(gap) * size;
}
