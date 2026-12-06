import type { SimEvent } from "./event"
import type { SimTask } from "./simtask"

export type SimState = {
  SimTasks: SimTask[],
  SimEvents: SimEvent[],

}
