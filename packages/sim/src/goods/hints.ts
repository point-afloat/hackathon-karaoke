import type { UUID } from "node:crypto";
import type { SimState } from "../types/simstate";

// A hint for a player's brief, bought from the fortune teller with the coins of their elf. The text is written and kept by the server
// (it is private to the player); the sim only takes the coins and counts the hints.
export const STARTING_COINS = 5; // what an elf has when it joins, so a new player can buy something at once
export const HINT_PRICE = 4;
export const HINT_MAX = 3;

export type NoHint = "no elf yet" | "not enough coins" | "no hints left";

// Why this elf cannot buy a hint now, or undefined when it can.
export function whyNoHint(state: SimState, workerId: UUID): NoHint | undefined {
  const worker = state.Workers.find((w) => w.id === workerId);
  if (!worker || worker.releasing) return "no elf yet";
  if ((worker.hints ?? 0) >= HINT_MAX) return "no hints left";
  if ((worker.coins ?? 0) < HINT_PRICE) return "not enough coins";
  return undefined;
}
