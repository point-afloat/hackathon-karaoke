import { randomUUID } from "node:crypto";
import type { SimContext } from "../../../types/SimContext";
import type { SimTask } from "../../../types/simtask";
import type { TaskProducer } from "./TaskProducer";

const REFILL_TICKS = 3;

export class StallTaskProducer implements TaskProducer {
  constructor(private lowStockRatio = 0.2) {}

  produceTasks(simContext: SimContext): SimTask[] {
    return simContext.state.Stalls.filter(
      (stall) => stall.stock <= stall.maxStock * this.lowStockRatio,
    )
      .filter(
        (stall) =>
          !simContext.state.SimTasks.some(
            (t) => t.type === "refill" && t.stallId === stall.id,
          ),
      )
      .map(
        (stall): SimTask => ({
          id: randomUUID(),
          type: "refill",
          stallId: stall.id,
          ticksToFinish: REFILL_TICKS,
        }),
      );
  }
}
