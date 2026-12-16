import { createId } from "../../../rng";
import type { SimEvent } from "../../../types/SimEvent";
import type { EventProducer } from "./EventProducer";
import type { SimContext } from "../../../types/SimContext";

// A calm market: a crowd comes or goes about once every four minutes, and never more than 3.
export const VISITOR_CHANGE_CHANCE = 0.004;
export const MAX_VISITOR_STEP = 3;

export class VisitorChangeProducer implements EventProducer {
  produceEvent(simContext: SimContext): SimEvent[] {
    const randomNumber = simContext.rng() * 100;

    if (randomNumber < VISITOR_CHANGE_CHANCE * 100) {
      const factor = simContext.rng() * 100 > 10 ? 1 : -1;
      const deltaVisitors: number = Math.round(simContext.rng() * MAX_VISITOR_STEP * factor);
      return [{ id: createId(simContext.rng), type: "visitor_change", delta: deltaVisitors }];
    }

    return [];

  }
}
