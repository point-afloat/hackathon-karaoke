import type { SimEvent } from "../../types/event";
import type { SimContext } from "../../types/SimContext";
import type { EventProducer } from "./EventProducers/EventProducer";

export class EventSystem {

  eventProducers: EventProducer[] = [];

  addProducer(producer: EventProducer) {
    this.eventProducers.push(producer);
  }


  getEvents(simContext: SimContext): SimEvent[] {
    const events: SimEvent[] = [];

    for (const eventProducer of this.eventProducers) {
      events.push(...eventProducer.produceEvent(simContext));
    }

    return events;
  }

}
