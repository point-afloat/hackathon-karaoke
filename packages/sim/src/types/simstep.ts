import type { SimEvent } from "./event";
import type { UUID } from "node:crypto"
import type { SimTask } from "./simtask";

export type SimStep = {
  id: UUID,
  events?: SimEvent[],
  tasks?: SimTask[],
}

