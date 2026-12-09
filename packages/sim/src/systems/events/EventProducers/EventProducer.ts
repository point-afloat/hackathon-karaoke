import type { SimEvent } from "../../../types/event";
import type { SimContext } from "../../../types/SimContext";

export interface EventProducer {

  produceEvent(simContext: SimContext): SimEvent[];
}
