import { randomInt } from "node:crypto";
import type { SimEvent } from "../../types/event";

export interface EventProducer {

  produceEvent(): SimEvent;
}
