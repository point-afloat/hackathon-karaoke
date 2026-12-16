// The kinds of task, with what each is worth and how long it takes. One table, so tuning
// is one place. `effort` is the stamina a worker spends (used once workers have stamina).
export const TASK_KIND_NAMES = ["refill", "polish_stall", "decorate_square", "help_visitor"] as const;
export type TaskKind = (typeof TASK_KIND_NAMES)[number];

export const TASK_KINDS: Record<TaskKind, { value: number; ticks: number; effort: number }> = {
  refill: { value: 1, ticks: 10, effort: 10 },
  polish_stall: { value: 3, ticks: 20, effort: 25 },
  decorate_square: { value: 5, ticks: 40, effort: 40 },
  help_visitor: { value: 2, ticks: 15, effort: 15 },
};

// Stamina: workers have up to STAMINA_MAX; taking a task spends its effort, and a worker
// without a task regains STAMINA_REGEN a tick (twice that with a treat).
export const STAMINA_MAX = 100;
export const STAMINA_REGEN = 0.5;

// A refill brings a stall back by this many units; a stall asks for one task per chunk
// it is missing, and for at most MAX_OPEN_REFILLS at a time.
export const REFILL_CHUNK = 10;
export const MAX_OPEN_REFILLS = 5;
// A stall only starts asking for refills once its stock (counting refills already asked for) is down to this share of the maximum;
// once refills are open it keeps asking until it is full again, so the elves refill in rounds and not for every few units sold.
export const REFILL_BELOW = 0.5;

// Polishing a stall makes it more attractive for a while.
export const POLISH_FACTOR = 1.3;
export const POLISH_TICKS = 300;

// Decorations on the square: each adds a little to the service score, up to a cap.
export const MAX_DECORATIONS = 10;
export const DECORATION_BONUS = 0.02;

// The chance per tick that polish and decorate work turns up. Tuned with SALE_PER_VISITOR and HELP_CHANCE_PER_VISITOR so that four elves get about one task a minute each (about 4 a minute in all at a tick a second).
export const POLISH_CHANCE = 0.003; // per stall without an open polish task: about one every 5 minutes per stall
export const DECORATE_CHANCE = 0.004; // about one every 4 minutes, until the square has its decorations

// Wishes that are not tasks: what a player's elf likes to do with its free time. Petting the cats is
// a private pastime: no task is made for it, it earns nothing and the sim keeps no state for it. It
// can be a player's first wish (the viewer then lets the elf follow the cats) or be refused.
export const PASTIME_NAMES = ["pet_cat"] as const;
export type Pastime = (typeof PASTIME_NAMES)[number];

// Everything a player can rank or refuse: the task kinds and the pastimes.
export const WISH_NAMES = [...TASK_KIND_NAMES, ...PASTIME_NAMES] as const;
export type Wish = (typeof WISH_NAMES)[number];

// Visitors sometimes need a helping hand: a chance per visitor per tick, at most MAX_OPEN_HELP open
// at a time, and a happy visitor tells friends (HELP_VISITORS more visitors when it is done).
export const HELP_CHANCE_PER_VISITOR = 0.0003;
export const MAX_OPEN_HELP = 4;
export const HELP_VISITORS = 2;

// Preferences are valid when every wish is a known kind or pastime, no kind is repeated within a
// list, and no kind is both ordered and refused.
export function validPreferences(order: readonly unknown[], refused: readonly unknown[]): boolean {
  const known = (k: unknown): k is Wish => typeof k === "string" && (WISH_NAMES as readonly string[]).includes(k);
  if (!order.every(known) || !refused.every(known)) return false;
  if (new Set(order).size !== order.length || new Set(refused).size !== refused.length) return false;
  return !order.some((k) => refused.includes(k));
}
