import type { UUID } from "node:crypto";
import type { StallBoostReason } from "../types/SimEvent";
import type { Wish } from "../types/taskKinds";

// Something that happens to the market from outside the sim. Worker ids are
// supplied by the sender.
export type SimInput =
  | { type: "worker_join"; workerId: UUID }
  | { type: "worker_release"; workerId: UUID }
  // Visitors arrive (positive) or leave (negative); the count never goes below zero.
  | { type: "visitor_change"; delta: number }
  // Asks for a refill task for a stall.
  | { type: "create_task"; stallId: UUID }
  // Adds a stall like the initial one, with this stock (full when left out).
  | { type: "add_stall"; stock?: number }
  // The market opens (the first stall opens with it); nothing happens when it is already open.
  | { type: "open_market" }
  // La Befana comes on demand (the test controls); nothing happens while she is there.
  // `stay: "market"` keeps her until the market opens (the opening); without it the visit lasts BEFANA_TICKS (the test control).
  | { type: "call_befana"; stay?: "market" }
  // The first stall is released, once the market is open.
  | { type: "open_first_stall" }
  // A player found the man in the striped hat: only the first one of the day counts.
  | { type: "find_stripes"; workerId: UUID }
  // Cozy events on demand, with details drawn like the random ones.
  // `reason` picks why (for a street musician on demand); left out it is drawn like the random ones.
  | { type: "boost_stall"; stallId: UUID; reason?: StallBoostReason }
  | { type: "weather" }
  // A choir comes (with its stall boosts); nothing happens while one is already singing.
  | { type: "choir" }
  | { type: "treat_worker"; workerId: UUID }
  // Replaces a worker's wishes for which tasks to take. Invalid wishes make no event.
  | { type: "set_preferences"; workerId: UUID; order: Wish[]; refused: Wish[] }
  // A commit by this worker, made in this 5-minute bin of the market's day (0 to 287). Lights the tree.
  | { type: "commit"; workerId: UUID; bin: number }
  // An agent of this worker finished: an ornament goes on the tree.
  | { type: "hang_ornament"; workerId: UUID }
  // A player buys a good at a stall with their elf's coins. Not valid (see whyNot) makes no event.
  | { type: "buy_item"; workerId: UUID; stallId: UUID; itemId: string }
  | { type: "set_worn"; workerId: UUID; itemId: string; on: boolean }
  // A player buys a hint from the fortune teller with their elf's coins. Not valid (see whyNoHint) makes no event.
  | { type: "buy_hint"; workerId: UUID };
