import type { SimState } from "./types/simstate";
import { TestProducer } from "./systems/events/EventProducers/TestProducer";
import { EventSystem } from "./systems/events/EventSystem";
import { TaskSystem } from "./systems/tasks/TaskSystem";
import { createRng } from "./rng";
import { randomUUID } from "node:crypto";
import { StallSystem } from "./systems/stalls/StallSystem";
import { StallTaskProducer } from "./systems/tasks/TaskProducers/StallTaskProducer";
import { WorkerSystem } from "./systems/workers/WorkerSystem";
import type { WorkerElf } from "./types/Worker";

const testProducer = new TestProducer();
const eventSystem = new EventSystem();
eventSystem.addProducer(testProducer);

const workerSystem = new WorkerSystem();
const testWorker: WorkerElf = { id: randomUUID() };

const stallTaskProducer = new StallTaskProducer(0.8);
const taskSystem = new TaskSystem();
taskSystem.addProducer(stallTaskProducer);

const testStallSystem = new StallSystem();

const TestStall = {
  id: randomUUID(),
  type: "test",
  baseAttractiveness: 0.4,
  stock: 100,
  maxStock: 100,
  modifiers: [],
};

const initialState: SimState = {
  tick: 0,
  SimTasks: [],
  SimEvents: [],
  visitors: 10,
  Stalls: [TestStall],
  Workers: [testWorker],
};

function nextSimState(previousState: SimState): SimState {
  const simContext = {
    tick: previousState.tick,
    rng: createRng(1729 + previousState.tick),
    state: previousState,
  };

  // get events
  const events = eventSystem.getEvents(simContext);
  const stallUpdates = testStallSystem.updateStalls(simContext);

  const mid: SimState = {
    ...previousState,
    SimEvents: [...previousState.SimEvents, ...events],
    Stalls: stallUpdates,
  };

  // get tasks
  const tasks = taskSystem.getTasks({ ...simContext, state: mid });
  const withTasks: SimState = {
    ...mid,
    SimTasks: [...mid.SimTasks, ...tasks],
  };

  // workers: count down, finish, then take new tasks
  const work = workerSystem.makeWork({ ...simContext, state: withTasks });

  return {
    ...withTasks,
    tick: previousState.tick + 1,
    SimTasks: work.tasks,
    Stalls: testStallSystem.applyRefills(withTasks.Stalls, work.finished),
  };
}

const TICKS = 10;
let state: SimState = initialState;

const stateLog: SimState[] = [];

for (let i = 0; i < TICKS; i++) {
  state = nextSimState(state);
  stateLog.push(state);
  console.log(state);
}
