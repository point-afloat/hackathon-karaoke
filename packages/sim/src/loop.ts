import type { SimState } from "./types/simstate";
import { TestProducer } from "./systems/events/event_producers/test_producer";
import { EventSystem } from "./systems/events/event_system";

const testProducer = new TestProducer();
const eventSystem = new EventSystem;

eventSystem.addProducer(testProducer);



function nextSimState(previousState: SimState): SimState {

  // get events
  const events = eventSystem.getEvents();
  // get tasks
  // workers assign tasks

  return { SimTasks: [], SimEvents: events };

}

const previousState = { SimTasks: [], SimEvents: [] };

const nextState = nextSimState(previousState);

console.log(nextState);


