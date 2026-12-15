import type { UUID } from "node:crypto";
import type { Wish } from "./taskKinds";

// What a player wants their character to take: kinds (and pastimes) to take first, in order, and
// ones never to take. Kinds in neither list rank after the ordered ones, by value.
export type TaskPreferences = { order: Wish[]; refused: Wish[] };

export type WorkerElf = {
  id: UUID;
  // Set once the worker was asked to leave: it takes no new tasks, finishes its
  // current one, and is removed in the tick that task finishes.
  releasing?: boolean;
  // While the tick is below this, the elf has a treat and works twice as fast.
  treatUntilTick?: number;
  // Refill tasks this elf has finished, and the level that follows from it (1 to 3).
  // Missing means 0 and level 1. The level changes nothing about how the elf works.
  refills?: number;
  level?: number;
  // Coins earned from finished tasks (their value); missing means 0.
  coins?: number;
  // Strength for hard tasks, 0 to 100; missing means 100. Spent and regained by later rules.
  stamina?: number;
  // Cosmetics bought at stalls, in the order bought; missing means none.
  wears?: string[];
  // How many hints from the fortune teller this elf has bought (the text is kept by the server, never here); missing means 0.
  hints?: number;
  // How many of each good this elf has bought (the per-good limit); missing means none.
  bought?: Record<string, number>;
  // While the tick is below this, the elf's tasks progress slowly (the trade-off of a boost); missing means it is not sluggish.
  sluggishUntilTick?: number;
  // How much of a tick's work gets done while sluggish (above 0 and below 1); missing means 0.5.
  sluggishFactor?: number;
  // The player's wishes for which tasks to take; missing means the default (by value).
  preferences?: TaskPreferences;
};
