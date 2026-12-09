import type { SimContext } from "../../types/SimContext";
import type { SimTask } from "../../types/simtask";
import type { Stall } from "../../types/stall";

export class StallSystem {




  private demand(stall: Stall) {
    return stall.baseAttractiveness;
  }

  private computeStock(visitors: number, stall: Stall): number {

    return stall.stock - Math.min(stall.stock, Math.round(visitors * this.demand(stall)));
  }

  updateStalls(simContext: SimContext): Stall[] {
    return simContext.state.Stalls.map(stall => {

      return { ...stall, stock: this.computeStock(simContext.state.visitors, stall) };

    })
  }

  // Finished refill tasks put the stall back to full stock.
  applyRefills(stalls: Stall[], finished: SimTask[]): Stall[] {
    const refilled = new Set(
      finished.filter((t) => t.type === "refill").map((t) => t.stallId),
    );
    return stalls.map((s) =>
      refilled.has(s.id) ? { ...s, stock: s.maxStock } : s,
    );
  }



}

