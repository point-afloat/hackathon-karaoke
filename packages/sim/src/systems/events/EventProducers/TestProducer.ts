import { randomUUID } from "node:crypto";
import type { SimEvent } from "../../../types/event";
import type { EventProducer } from "./EventProducer";
import type { SimContext } from "../../../types/SimContext";

export class TestProducer implements EventProducer {
  produceEvent(simContext: SimContext): SimEvent[] {
    const randomNumber = simContext.rng() * 100;

    if (randomNumber < 20) {
      return [{ id: randomUUID(), random: randomNumber }];
    }

    return [];

  }
}
