import type { UUID } from "node:crypto";
import type { SimEvent } from "./SimEvent";
import type { SimTask } from "./simtask";
import type { MarketState } from "./market";
import type { Stall } from "./stall";
import type { TreeState } from "./tree";
import type { WorkerElf } from "./Worker";

export type SimState = {
  seed: number;
  tick: number;
  SimTasks: SimTask[];
  SimEvents: SimEvent[];
  Stalls: Stall[];
  visitors: number;
  Workers: WorkerElf[];
  // How well the market is serving, 0 to 1, from the end of the latest tick. Missing
  // in the initial state. The visitors drift towards a crowd that matches it.
  service?: number;
  // Decorations put up on the square by finished decorate tasks; missing means 0.
  decorations?: number;
  // What the team has done, shown on the tree; missing means no commits and no ornaments.
  tree?: TreeState;
  // The choir singing by the tree now; missing means none. Set by a `choir` event, removed when the tick reaches endTick.
  // Whether the market is open and how its opening is going; missing means an open market.
  market?: MarketState;
  // La Befana, who comes when the market opens; missing means she is not there. Removed when the tick reaches endTick.
  // Who found the man in the striped hat, and when; missing means he has not been found (and in older days). Once set it never changes.
  stripes?: { foundBy: UUID; tick: number };
  // endTick is missing while she stays until the market opens (the opening sets it); old days always have one
  befana?: { id: UUID; startTick: number; endTick?: number };
  choir?: { id: UUID; startTick: number; endTick: number };
};
