import { createId } from "../../../rng";
import type { SimContext } from "../../../types/SimContext";
import type { SimTask } from "../../../types/simtask";
import { MAX_OPEN_REFILLS, REFILL_BELOW, REFILL_CHUNK, TASK_KINDS } from "../../../types/taskKinds";
import type { TaskProducer } from "./TaskProducer";

// Kept for code that names the duration of a refill.
export const REFILL_TICKS = TASK_KINDS.refill.ticks;

// A stall asks for one refill per chunk of units it is missing: the units missing, less
// the chunks already asked for, must be at least a chunk, and at most MAX_OPEN_REFILLS
// refills are open at a time. It starts asking only when it is down to REFILL_BELOW of its stock;
// while a refill is open it keeps asking until it is full.
export class StallTaskProducer implements TaskProducer {
  produceTasks(simContext: SimContext): SimTask[] {
    const tasks: SimTask[] = [];
    for (const stall of simContext.state.Stalls) {
      let open = simContext.state.SimTasks.filter((t) => t.type === "refill" && t.stallId === stall.id).length;
      const low = stall.stock + open * REFILL_CHUNK <= stall.maxStock * REFILL_BELOW;
      while ((low || open > 0) && open < MAX_OPEN_REFILLS && stall.maxStock - stall.stock - open * REFILL_CHUNK >= REFILL_CHUNK) {
        tasks.push({
          id: createId(simContext.rng),
          type: "refill",
          stallId: stall.id,
          ticksToFinish: REFILL_TICKS,
        });
        open++;
      }
    }
    return tasks;
  }
}
