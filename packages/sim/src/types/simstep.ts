import type { SimEvent } from "./event.ts";
import type { UUID } from "node:crypto"
import type { SimTask } from "./simtask.js";

export type SimStep = {
  id: UUID,
  events?: SimEvent[],
  tasks?: SimTask[],
}

