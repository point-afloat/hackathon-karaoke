import type { SimEvent } from "../types/SimEvent";
import type { SimState } from "../types/simstate";
import type { SimTask } from "../types/simtask";
import type { TickRecord } from "../types/TickRecord";

// One recorded tick: the state after it plus what happened during it.
export type Frame = {
  tick: number;
  state: SimState;
  events: SimEvent[];
  createdTasks: SimTask[];
  finishedTasks: SimTask[];
};

// Holds references, not copies: states are never mutated.
export function toFrame(record: TickRecord): Frame {
  return {
    tick: record.tick,
    state: record.next,
    events: record.events,
    createdTasks: record.createdTasks,
    finishedTasks: record.finishedTasks,
  };
}
