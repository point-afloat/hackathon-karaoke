import type { SimEvent } from "../../../types/SimEvent";
import type { SimContext } from "../../../types/SimContext";

export interface EventProducer {

  produceEvent(simContext: SimContext): SimEvent[];
}
