import type { EventProducer } from "./event_producer";

export class EventSystem {

  eventProducers: EventProducer[] = [];

  addProducer(producer: EventProducer) {
    this.eventProducers.push(producer);
  }


  getEvents() {
    const events = [];
    for (const eventProducer of this.eventProducers) {
      events.push(eventProducer.produceEvent());
    }
    return events;
  }

}
