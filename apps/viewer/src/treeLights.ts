// The Christmas tree as the time line of the day. Each player has a string of lights winding from the foot of the tree (the start
// of the day) to the star (the end), one bulb per time slot, and every commit makes that player's bulb in that slot burn brighter.
// Commits are kept as 5-minute bins of the day (see the sim's tree); here they are grouped into slots with the settings in force
// now, so changing the end time or the slot length only re-spaces the bulbs. Everything is a pure function of the recorded tree.
import type { Point } from "./layout.js";

export type ViewTree = {
  commits: Record<string, Record<string, number>>; // worker id -> bin -> commits, the workers in the order they first committed
  ornaments: string[]; // who hung each ornament, oldest first
};

// Minutes of the day, so 09:00 is 540.
export type TreeSettings = { start: number; end: number; slotMinutes: number; players: number };
export const DEFAULT_TREE_SETTINGS: TreeSettings = { start: 9 * 60, end: 14 * 60, slotMinutes: 60, players: 4 };

// The settings the server sends with the clock ("09:00" times), as minutes of the day; anything missing or wrong gives the defaults.
export function treeSettingsOf(clock: { tree?: { start?: unknown; end?: unknown; slotMinutes?: unknown; players?: unknown } } | undefined): TreeSettings {
  const t = clock?.tree;
  const minutes = (v: unknown): number | undefined => {
    const m = typeof v === "string" ? /^(\d{1,2}):(\d{2})$/.exec(v) : null;
    return m && Number(m[1]) <= 23 && Number(m[2]) <= 59 ? Number(m[1]) * 60 + Number(m[2]) : undefined;
  };
  const start = minutes(t?.start);
  const end = minutes(t?.end);
  const slot = t?.slotMinutes;
  const players = t?.players;
  if (start === undefined || end === undefined || end <= start) return DEFAULT_TREE_SETTINGS;
  return {
    start,
    end,
    slotMinutes: typeof slot === "number" && Number.isInteger(slot) && slot >= 5 ? slot : DEFAULT_TREE_SETTINGS.slotMinutes,
    players: typeof players === "number" && Number.isInteger(players) && players >= 1 && players <= 8 ? players : DEFAULT_TREE_SETTINGS.players,
  };
}

export const BIN_MINUTES = 5;
// commits in a slot that give stage 1, 2, 3 and 4 (stage 0, a dim bulb, is no commit)
export const STAGE_THRESHOLDS: readonly number[] = [1, 3, 6, 10];
export const STAGES = STAGE_THRESHOLDS.length + 1;
export const BULB_COLOURS = 4;

export const slotCount = (s: TreeSettings): number => Math.max(1, Math.ceil((s.end - s.start) / s.slotMinutes));

// The slot a bin falls in; before the start is the first slot, from the end on the last.
export function slotOfBin(bin: number, s: TreeSettings): number {
  const slot = Math.floor((bin * BIN_MINUTES - s.start) / s.slotMinutes);
  return Math.min(Math.max(slot, 0), slotCount(s) - 1);
}

export const stageOf = (commits: number): number => STAGE_THRESHOLDS.filter((t) => commits >= t).length;

// One player's commits in each slot.
export function treeSlots(bins: Record<string, number> | undefined, s: TreeSettings): number[] {
  const slots = new Array<number>(slotCount(s)).fill(0);
  for (const [bin, n] of Object.entries(bins ?? {})) {
    if (Number.isFinite(Number(bin)) && n > 0) slots[slotOfBin(Number(bin), s)]! += n;
  }
  return slots;
}

export type Bulb = { player: number; slot: number; stage: number; commits: number };

// Every bulb of the tree: one per slot for each of the first `players` players, in slot order within a wire. Players who have not
// committed yet still have their wire, with dim bulbs.
export function treeBulbs(tree: ViewTree | undefined, s: TreeSettings): Bulb[] {
  const workers = Object.keys(tree?.commits ?? {});
  const bulbs: Bulb[] = [];
  for (let player = 0; player < s.players; player++) {
    const counts = treeSlots(workers[player] ? tree?.commits[workers[player]!] : undefined, s);
    counts.forEach((commits, slot) => bulbs.push({ player, slot, stage: stageOf(commits), commits }));
  }
  return bulbs;
}

// The tree's shape for the wire. One wire is strung back and forth across the tree, a swag for every time slot, the first slot at the foot and
// the last under the star. The players' bulbs hang along a swag at even spacing, the first player on the left, so each row of lights is one
// slot and every column of colour is one player.
export const WIRE = { bottom: 98, top: 56, sag: 2, halfBottom: 22, halfTop: 5, spread: 0.85 };

export const rowY = (slot: number, s: TreeSettings): number => WIRE.bottom + (WIRE.top - WIRE.bottom) * ((slot + 0.5) / slotCount(s));
// how far the tree reaches to each side at height y
export const rowHalf = (y: number): number => WIRE.halfTop + (WIRE.halfBottom - WIRE.halfTop) * ((y - WIRE.top) / (WIRE.bottom - WIRE.top));
// A hanging string bows down in the middle like a catenary (cosh): `sag` pixels lower in the middle than at the two ends, level at the ends.
const swag = (y: number, dx: number, half: number): number => {
  const k = 2.4 / half;
  return y + (WIRE.sag * (Math.cosh(k * half) - Math.cosh(k * dx))) / (Math.cosh(k * half) - 1);
};

// Where a bulb hangs: on its slot's swag, at its player's place along it.
export function bulbPoint(b: Bulb, s: TreeSettings, centreX: number): Point {
  const y = rowY(b.slot, s);
  const half = rowHalf(y);
  const dx = half * WIRE.spread * ((2 * (b.player + 0.5)) / Math.max(s.players, 1) - 1);
  return { x: centreX + dx, y: swag(y, dx, half) };
}

// The wire itself: one plain line per slot, from one edge of the tree to the other with a slight bow, and no pieces joining them.
export function wirePath(s: TreeSettings, centreX: number): Point[][] {
  return Array.from({ length: slotCount(s) }, (_, slot) => {
    const y = rowY(slot, s);
    const half = rowHalf(y);
    const line: Point[] = [];
    for (let i = -Math.round(half); i <= Math.round(half); i++) line.push({ x: centreX + i, y: swag(y, i, half) });
    return line;
  });
}

// The stage drawn now: a sparkling bulb twinkles between its two top stages, each one out of step with the others.
export function shownStage(b: Bulb, seconds: number): number {
  if (b.stage < STAGES - 1) return b.stage;
  return Math.sin(seconds * 4 + b.slot * 1.7 + b.player * 2.3) > -0.3 ? b.stage : b.stage - 1;
}

export const BULB_NAMES = (player: number, stage: number): string => `bulb_${player % BULB_COLOURS}_${stage}`;

// ---- the preview of the debug panel (only in the browser, nothing is recorded) ----

const PREVIEW_WORKERS = ["p0", "p1", "p2", "p3"];
export const PREVIEW_STEPS = ["every bulb dim", "every bulb lit", "every bulb bright", "every bulb big", "every bulb sparkling", "a busy day", "a busy day with ornaments"] as const;

// A tree to look at, in every stage. `step` goes through PREVIEW_STEPS; the commits are put in the 5-minute bins of the settings' day.
export function previewTree(step: number, s: TreeSettings): ViewTree {
  const n = ((step % PREVIEW_STEPS.length) + PREVIEW_STEPS.length) % PREVIEW_STEPS.length;
  const commits: ViewTree["commits"] = {};
  const slots = slotCount(s);
  const binOfSlot = (slot: number): number => Math.floor((s.start + slot * s.slotMinutes) / BIN_MINUTES);
  PREVIEW_WORKERS.slice(0, s.players).forEach((w, p) => {
    const bins: Record<string, number> = {};
    for (let slot = 0; slot < slots; slot++) {
      // a busy day: each player ramps up through the day at their own pace, from nothing to sparkling
      const count = n <= 4 ? (n === 0 ? 0 : STAGE_THRESHOLDS[n - 1]!) : Math.max(0, Math.round(((slot + 1 + p) / (slots + 3)) * 12 - 2 + (p % 2 === 0 ? 0 : -2)));
      if (count > 0) bins[binOfSlot(slot)] = count;
    }
    commits[w] = bins;
  });
  const ornaments = n === 6 ? Array.from({ length: 24 }, (_, i) => `ornament-${i}`) : [];
  return { commits, ornaments };
}
