import type { SimEvent } from "./SimEvent";
import type { SimState } from "./simstate";
import type { SimTask } from "./simtask";

// Everything the sim reports about one tick. `prev` and `next` are the actual
// state objects (states are never mutated), so recorders can snapshot, diff or
// summarize without copying.
export type TickRecord = {
  tick: number; // tick number after advancing; equals next.tick
  prev: SimState;
  next: SimState;
  events: SimEvent[]; // events applied this tick, including ones that already left the state
  createdTasks: SimTask[];
  finishedTasks: SimTask[];
};

export type TickResult = {
  state: SimState;
  record: TickRecord;
};
