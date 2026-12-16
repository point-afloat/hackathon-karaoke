import type { SimContext } from "../../types/SimContext";
import type { SimTask } from "../../types/simtask";
import type { Stall } from "../../types/stall";
import { POLISH_FACTOR, POLISH_TICKS, REFILL_CHUNK } from "../../types/taskKinds";

// How much stock one visitor buys from a stall in a tick, at the stall's share. Tuned for four elves who should get about one task a
// minute each: with the opening crowd of 10 visitors the market sells 0.2 units a tick, which is a refill (10 units) every 50 ticks,
// about 1.2 a minute; the polish, decoration and help tasks bring the rest to about 4 a minute (see taskKinds.ts).
export const SALE_PER_VISITOR = 0.02;

export class StallSystem {




  // Base attractiveness times the factors of the modifiers that are active at the tick.
  private effectiveAttractiveness(stall: Stall, tick: number): number {
    return stall.modifiers
      .filter((m) => m.expiresAtTick > tick)
      .reduce((value, m) => value * m.factor, stall.baseAttractiveness);
  }

  updateStalls(simContext: SimContext): Stall[] {
    const { tick, state } = simContext;
    const effective = state.Stalls.map((stall) => this.effectiveAttractiveness(stall, tick));
    const total = effective.reduce((sum, value) => sum + value, 0);

    return state.Stalls.map((stall, i) => {
      // a stall's share of the visitors: the shares of all stalls add up to 1
      const share = total > 0 ? effective[i]! / total : 0;
      const sold = state.visitors * share * SALE_PER_VISITOR;
      return {
        ...stall,
        stock: stall.stock - Math.min(stall.stock, sold),
        // keep only what is still active in the next tick
        modifiers: stall.modifiers.filter((m) => m.expiresAtTick > tick + 1),
      };
    });
  }

  // Each finished refill adds one chunk to its stall, never above the maximum.
  applyRefills(stalls: Stall[], finished: SimTask[]): Stall[] {
    const chunks = new Map<string, number>();
    for (const t of finished) {
      if (t.type === "refill" && t.stallId) chunks.set(t.stallId, (chunks.get(t.stallId) ?? 0) + 1);
    }
    return stalls.map((s) => {
      const n = chunks.get(s.id);
      return n ? { ...s, stock: Math.min(s.maxStock, s.stock + n * REFILL_CHUNK) } : s;
    });
  }

  // A finished polish gives its stall a modifier for a while, like a cozy boost.
  applyPolish(stalls: Stall[], finished: SimTask[], tick: number): Stall[] {
    const polished = new Set(finished.filter((t) => t.type === "polish_stall").map((t) => t.stallId));
    return stalls.map((s) =>
      polished.has(s.id)
        ? { ...s, modifiers: [...s.modifiers, { factor: POLISH_FACTOR, expiresAtTick: tick + POLISH_TICKS }] }
        : s,
    );
  }
}
