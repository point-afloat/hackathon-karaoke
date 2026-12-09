import type { SimEvent } from "./event";
import type { SimTask } from "./simtask";
import type { Stall } from "./stall";
import type { WorkerElf } from "./Worker";

export type SimState = {
  tick: number;
  SimTasks: SimTask[];
  SimEvents: SimEvent[];
  Stalls: Stall[];
  visitors: number;
  Workers: WorkerElf[];
};
