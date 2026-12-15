import type { UUID } from "node:crypto";
import type { Wish } from "./taskKinds";

type EventBase = {
  id: UUID;
  //tick: number;
  // Set for events whose effect lasts; the event leaves the state at this tick.
  // Instant events leave this out and are dropped after the tick they were applied.
  expiresAtTick?: number;
};

export type VisitorChangeEvent = EventBase & {
  type: "visitor_change";
  delta: number;
};

// A worker joins the market. The id is supplied by whoever sent the input.
export type WorkerJoinEvent = EventBase & {
  type: "worker_join";
  workerId: UUID;
};

// A worker is asked to leave once it has finished its current task.
export type WorkerReleaseEvent = EventBase & {
  type: "worker_release";
  workerId: UUID;
};

// A refill task is created for a stall (by an input, not by a producer).
export type TaskCreateEvent = EventBase & {
  type: "task_create";
  stallId: UUID;
};

// A stall is added to the market (by an input). The stall's id is the event's id.
export const STALL_ADD_REASONS = ["market_open", "activity"] as const;
export type StallAddReason = (typeof STALL_ADD_REASONS)[number];

// `reason` is set when the opening rule opened the stall; stalls added by hand have none.
export type StallAddEvent = EventBase & {
  type: "stall_add";
  stock?: number;
  reason?: StallAddReason;
};

// The market opens (by an input, when every ready player has their brief, or after a wait): open, every stall still closed.
export type MarketOpenEvent = EventBase & {
  type: "market_open";
};

// The first stall is released (by an input, when every ready player has an elf, or after a wait). The opening rule then opens it.
export type StallReleaseEvent = EventBase & {
  type: "stall_release";
};

export const STALL_BOOST_REASONS = ["cat_in_window", "street_musician", "featured_in_paper", "choir_nearby"] as const;
export type StallBoostReason = (typeof STALL_BOOST_REASONS)[number];

// A stall becomes popular for a while. Always kind: the factor is above 1.
export type StallBoostEvent = EventBase & {
  type: "stall_boost";
  stallId: UUID;
  reason: StallBoostReason;
  factor: number;
  durationTicks: number;
};

export const WEATHER_KINDS = ["soft_snow", "starry_sky", "gingerbread_breeze"] as const;
export type WeatherKind = (typeof WEATHER_KINDS)[number];

// A cozy market-wide moment that brings visitors (delta is always positive).
export type WeatherEvent = EventBase & {
  type: "weather";
  kind: WeatherKind;
  delta: number;
};

export const TREAT_REASONS = ["hot_cocoa", "gingerbread", "knitted_scarf"] as const;
// The random treats come from TREAT_REASONS; the finder of the man in the striped hat gets one with the reason "stripes_found".
export type TreatReason = (typeof TREAT_REASONS)[number] | "stripes_found";

// An elf is given a treat and works twice as fast for a while.
export type WorkerTreatEvent = EventBase & {
  type: "worker_treat";
  workerId: UUID;
  reason: TreatReason;
  durationTicks: number;
};

// An elf reached a higher level. Made by the worker system at the end of the tick.
export type WorkerLevelUpEvent = EventBase & {
  type: "worker_level_up";
  workerId: UUID;
  level: number;
};

// A worker's wishes for which tasks to take were replaced (by an input). Kept in the tick
// record so a replay can show it.
export type PreferencesSetEvent = EventBase & {
  type: "preferences_set";
  workerId: UUID;
  order: Wish[];
  refused: Wish[];
};

// A choir comes to sing by the tree: visitors arrive once (delta is always positive) and the choir stays in the state for durationTicks.
export type ChoirEvent = EventBase & {
  type: "choir";
  durationTicks: number;
  delta: number;
};

// La Befana arrives at the market (made once). With durationTicks she stays that long; without, she stays until the market opens.
export type BefanaArriveEvent = EventBase & {
  type: "befana_arrive";
  durationTicks?: number;
};

// The man in the striped hat was found by this elf (made once a day, by an input).
export type StripesFoundEvent = EventBase & {
  type: "stripes_found";
  workerId: UUID;
};

// A worker committed: one more commit in this 5-minute bin of the market's day (by an input).
export type TreeLightEvent = EventBase & {
  type: "tree_light";
  workerId: UUID;
  bin: number;
};

// An ornament is hung on the tree for this worker (by an input).
export type OrnamentHangEvent = EventBase & {
  type: "ornament_hang";
  workerId: UUID;
};

// An elf bought a good at a stall (by an input that was valid when it was made).
// An elf puts a cosmetic it has bought on or off. Public; no text.
export type WornSetEvent = EventBase & { type: "worn_set"; workerId: UUID; itemId: string; on: boolean };

export type ItemBuyEvent = EventBase & {
  type: "item_buy";
  workerId: UUID;
  stallId: UUID;
  itemId: string;
};

// An elf bought a hint from the fortune teller (by an input that was valid when it was made). The hint itself is not here.
export type HintBuyEvent = EventBase & {
  type: "hint_buy";
  workerId: UUID;
};

export type SimEvent =
  | VisitorChangeEvent
  | WorkerJoinEvent
  | WorkerReleaseEvent
  | TaskCreateEvent
  | StallAddEvent
  | MarketOpenEvent
  | StallReleaseEvent
  | StallBoostEvent
  | WeatherEvent
  | ChoirEvent
  | BefanaArriveEvent
  | StripesFoundEvent
  | WorkerTreatEvent
  | WorkerLevelUpEvent
  | PreferencesSetEvent
  | TreeLightEvent
  | OrnamentHangEvent
  | ItemBuyEvent
  | WornSetEvent
  | HintBuyEvent;
