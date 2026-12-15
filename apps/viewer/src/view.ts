import type { ViewEvent, ViewRecording } from "./recording.js";
import type { ViewTree } from "./treeLights.js";

// A stall's stock as people read it: whole numbers (the simulation keeps fractions), "12/100".
export const stockText = (s: { stock: number; max: number }): string => `${Math.floor(s.stock)}/${Math.round(s.max)}`;

export type WorkerStatus = "busy" | "idle" | "releasing";

export type TickView = {
  tick: number;
  visitors: number;
  service: number | undefined; // missing in older recordings
  tree: ViewTree | undefined; // missing in days recorded before trees were kept
  stripes: { foundBy: string; tick: number } | undefined; // the man in the striped hat was found by this elf
  befana: { id: string; startTick: number; endTick?: number } | undefined; // La Befana is here now
  market?: { open: boolean; started?: boolean }; // missing in days that did not wait for the players
  choir: { id: string; startTick: number; endTick: number } | undefined; // the choir singing now
  stalls: { id: string; shortId: string; stock: number; max: number; fraction: number; boosted: boolean; musicianUntil?: number }[];
  workers: { id: string; shortId: string; status: WorkerStatus; treated: boolean; level: number; coins: number; wears?: string[]; hints?: number; bought?: Record<string, number>; sluggish?: boolean; catLover?: boolean }[];
  tasks: {
    id: string;
    shortId: string;
    type: string;
    stallId: string | undefined;
    assignee: string | undefined;
  }[];
  events: string[];
};

export const shortId = (id: string): string => id.slice(0, 4);

const signed = (n: number): string => (n > 0 ? `+${n}` : `${n}`);

function eventLine(event: ViewEvent): string {
  const head = `${event.type} ${shortId(event.id)}`;
  if (event.delta !== undefined) return `${head} ${signed(event.delta)}`;
  if (event.workerId !== undefined) return `${head} worker ${shortId(event.workerId)}`;
  return head;
}

// Position 0 is the initial state (tick 0, no events); position n is frame n.
// Releasing wins over busy: a released worker on its last task is still shown
// as releasing, and the task lists it as assignee.
// When the street musician at this stall must leave (the latest end of an active boost with that reason), or nothing when there is none.
export function musicianUntil(modifiers: { factor: number; expiresAtTick: number; reason?: string }[], tick: number): { musicianUntil?: number } {
  const ends = modifiers.filter((m) => m.reason === "street_musician" && m.factor > 1 && m.expiresAtTick > tick).map((m) => m.expiresAtTick);
  return ends.length > 0 ? { musicianUntil: Math.max(...ends) } : {};
}

export function tickView(recording: ViewRecording, position: number): TickView {
  if (!Number.isInteger(position) || position < 0 || position > recording.frames.length) {
    throw new RangeError(`position ${position} is outside 0..${recording.frames.length}`);
  }
  const frame = position === 0 ? undefined : recording.frames[position - 1];
  const state = frame ? frame.state : recording.initialState;
  const busy = new Set(state.SimTasks.flatMap((t) => (t.assignee ? [t.assignee] : [])));

  const tick = frame ? frame.tick : (recording.startTick ?? 0);

  return {
    tick,
    visitors: state.visitors,
    service: state.service,
    tree: state.tree,
    stripes: state.stripes,
    befana: state.befana,
    ...(state.market ? { market: state.market } : {}),
    choir: state.choir,
    stalls: state.Stalls.map((s) => ({
      id: s.id,
      shortId: shortId(s.id),
      stock: s.stock,
      max: s.maxStock,
      fraction: s.maxStock > 0 ? Math.min(Math.max(s.stock / s.maxStock, 0), 1) : 0,
      // popular right now: a modifier above 1 that is still active at this tick
      boosted: (s.modifiers ?? []).some((m) => m.factor > 1 && m.expiresAtTick > tick),
      ...musicianUntil((s.modifiers ?? []), tick),
    })),
    workers: state.Workers.map((w) => ({
      id: w.id,
      shortId: shortId(w.id),
      status: w.releasing ? "releasing" : busy.has(w.id) ? "busy" : "idle",
      treated: (w.treatUntilTick ?? 0) > tick,
      level: w.level ?? 1, // older recordings have no level
      coins: w.coins ?? 0, // nor coins
      wears: Array.isArray(w.wears) ? w.wears.filter((id) => typeof id === "string") : [], // nor cosmetics
      hints: typeof w.hints === "number" ? w.hints : 0, // nor hints bought
      bought: w.bought && typeof w.bought === "object" ? w.bought : {},
      sluggish: (w.sluggishUntilTick ?? 0) > tick, // nor the trade-off of a boost
      catLover: Array.isArray(w.preferences?.order) && w.preferences.order[0] === "pet_cat", // pet_cat is its top priority
    })),
    tasks: state.SimTasks.map((t) => ({
      id: t.id,
      shortId: shortId(t.id),
      type: t.type,
      stallId: t.stallId,
      assignee: t.assignee,
    })),
    events: frame ? frame.events.map(eventLine) : [],
  };
}

// One step of playback: forward by one, never past the last position.
export function nextPosition(position: number, last: number): number {
  return Math.min(position + 1, last);
}
