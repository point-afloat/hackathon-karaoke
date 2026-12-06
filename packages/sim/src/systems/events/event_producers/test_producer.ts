import { randomInt } from "crypto";
import type { SimEvent } from "../../../types/event";
import type { EventProducer } from "../event_producer";

export class TestProducer implements EventProducer {
  produceEvent(): SimEvent {

    return { random: randomInt(100) }
  }

}
