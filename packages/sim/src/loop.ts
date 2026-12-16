import type { SimState } from "./types/simstate";
import { VisitorChangeProducer } from "./systems/events/EventProducers/VisitorChangeProducer";
import { ChoirProducer, StallBoostProducer, WeatherProducer, WorkerTreatProducer } from "./systems/events/EventProducers/CozyProducers";
import { EventSystem } from "./systems/events/EventSystem";
import { TaskSystem } from "./systems/tasks/TaskSystem";
import { createId, createRng } from "./rng";
import { StallSystem } from "./systems/stalls/StallSystem";
import { StallTaskProducer } from "./systems/tasks/TaskProducers/StallTaskProducer";
import { DecorateTaskProducer, PolishTaskProducer, VisitorHelpTaskProducer } from "./systems/tasks/TaskProducers/MarketTaskProducers";
import { HELP_VISITORS, MAX_DECORATIONS } from "./types/taskKinds";
import { WorkerSystem } from "./systems/workers/WorkerSystem";
import type { WorkerElf } from "./types/Worker";
import type { SimEvent } from "./types/SimEvent";
import type { TickResult } from "./types/TickRecord";
import type { SimInput } from "./input/SimInput";
import { MIN_VISITORS, serviceScore, targetVisitors, visitorStep } from "./systems/market/Service";
import { TEST_STALL } from "./types/testStall";
import { inputsToEvents } from "./input/inputsToEvents";
import { CLOSED_MARKET, DEFAULT_RULES, STALL_SLOTS_MAX, stallsWanted, type MarketRules } from "./types/market";

const testProducer = new VisitorChangeProducer();
const eventSystem = new EventSystem();
eventSystem.addProducer(testProducer);
// after the visitor producer: it draws first, so its events do not change
eventSystem.addProducer(new StallBoostProducer());
eventSystem.addProducer(new WeatherProducer());
eventSystem.addProducer(new WorkerTreatProducer());
// the choir last: it is the rarest, and it draws after the others so their draws do not change
eventSystem.addProducer(new ChoirProducer());

const workerSystem = new WorkerSystem();

const taskSystem = new TaskSystem();
taskSystem.addProducer(new StallTaskProducer());
// the rarer work comes after the refills, so their draws do not change
taskSystem.addProducer(new PolishTaskProducer());
taskSystem.addProducer(new DecorateTaskProducer());
taskSystem.addProducer(new VisitorHelpTaskProducer());

const testStallSystem = new StallSystem();

export function createInitialState(seed: number): SimState {
  // Offset keeps these draws apart from the per-tick rng, which starts at seed + tick.
  const rng = createRng(seed ^ 0x9e3779b9);

  const testWorker: WorkerElf = { id: createId(rng) };
  const testStall = {
    id: createId(rng),
    type: TEST_STALL.type,
    baseAttractiveness: TEST_STALL.baseAttractiveness,
    stock: TEST_STALL.maxStock,
    maxStock: TEST_STALL.maxStock,
    modifiers: [],
  };

  return {
    seed,
    tick: 0,
    SimTasks: [],
    SimEvents: [],
    visitors: 10,
    Stalls: [testStall],
    Workers: [testWorker],
  };
}

// The start of a day that waits for its players: no stall, no elf (every elf is a player's), and a market that is not open yet.
// An `open_market` input opens it (visitors come, every stall still closed); an `open_first_stall` input releases the first stall.
export function createClosedMarket(seed: number): SimState {
  const state = createInitialState(seed);
  // an empty tree, so a viewer draws a bare tree (a missing tree means an old day, which shows the old time-driven baubles)
  // and no visitors until the market opens
  return { ...state, Stalls: [], Workers: [], visitors: 0, market: { ...CLOSED_MARKET }, tree: { commits: {}, ornaments: [] } };
}

// A day that skips the intro (a test or a rehearsal): the same bare start, but the market is already open and released, so the first
// stall opens in the first tick and the rest follow the team's activity. No Befana, no waiting for players.
export function createOpenMarket(seed: number): SimState {
  const state = createClosedMarket(seed);
  return { ...state, market: { open: true, opened: 0, tasksDone: 0, started: true, openedTick: 0 } };
}

// The stalls the opening rule opens this tick, one event each: the first when it is released, the others as the
// team's activity reaches the thresholds. Nothing for a state without a market record or a market that is not open.
function openingEvents(state: SimState, rng: () => number, rules: MarketRules): SimEvent[] {
  const market = state.market;
  if (!market?.open) return [];
  const missing = Math.min(stallsWanted(state, rules), STALL_SLOTS_MAX) - market.opened;
  return Array.from({ length: Math.max(missing, 0) }, (_, i): SimEvent => ({
    id: createId(rng),
    type: "stall_add",
    reason: market.opened + i === 0 ? "market_open" : "activity",
  }));
}

// `inputs` are what outside code sent for this tick. They become events applied
// after the producers' events; with none, the tick behaves as it always did.
export function nextSimState(previousState: SimState, inputs: SimInput[] = [], rules: MarketRules = DEFAULT_RULES): TickResult {
  const simContext = {
    tick: previousState.tick,
    rng: createRng(previousState.seed + previousState.tick),
    state: previousState,
  };

  // get events: the producers draw from the rng first, so inputs never change
  // what they produce; the input events follow
  // a market that waits for its players has no crowd and no street life: the random visitors, weather and choir stay away until it opens
  const waiting = previousState.market !== undefined && !previousState.market.open;
  const produced = waiting
    ? eventSystem.getEvents(simContext).filter((e) => e.type !== "visitor_change" && e.type !== "weather" && e.type !== "choir")
    : eventSystem.getEvents(simContext);
  const asked = [
    ...produced,
    ...inputsToEvents(inputs, simContext.rng, previousState),
  ];
  const afterAsked = eventSystem.applyEvents(previousState, asked);

  // then the stalls the market opens (the first one when it is released); they draw last, so nothing else changes
  const opening = openingEvents(afterAsked, simContext.rng, rules);
  const events = [...asked, ...opening];

  // apply only this tick's events, so later systems see the new visitor count
  const afterEvents = eventSystem.applyEvents(afterAsked, opening);

  const mid: SimState = {
    ...afterEvents,
    SimEvents: [...afterEvents.SimEvents, ...events],
    Stalls: testStallSystem.updateStalls({ ...simContext, state: afterEvents }),
  };

  // get tasks
  const tasks = taskSystem.getTasks({ ...simContext, state: mid });
  const withTasks: SimState = {
    ...mid,
    SimTasks: [...mid.SimTasks, ...tasks],
  };

  // workers: count down, finish, then take new tasks
  const work = workerSystem.makeWork({ ...simContext, state: withTasks });

  // level-ups happen at the end of the tick; they are told in the record, not kept in the state
  const levelUpEvents: SimEvent[] = work.levelUps.map((up) => ({
    id: createId(simContext.rng),
    type: "worker_level_up",
    workerId: up.workerId,
    level: up.level,
  }));

  const nextTick = previousState.tick + 1;

  const afterWork: SimState = {
    ...withTasks,
    tick: nextTick,
    // keep only events whose effect is still running
    SimEvents: withTasks.SimEvents.filter(
      (e) => e.expiresAtTick !== undefined && e.expiresAtTick > nextTick,
    ),
    SimTasks: work.tasks,
    Workers: work.workers,
    Stalls: testStallSystem.applyPolish(
      testStallSystem.applyRefills(withTasks.Stalls, work.finished),
      work.finished,
      nextTick,
    ),
    // a visitor who was helped tells friends: more visitors, before the drift of this tick
    visitors: withTasks.visitors + HELP_VISITORS * work.finished.filter((t) => t.type === "help_visitor").length,
    // each finished decorate task puts one decoration up, up to the cap
    decorations: Math.min(
      MAX_DECORATIONS,
      (withTasks.decorations ?? 0) + work.finished.filter((t) => t.type === "decorate_square").length,
    ),
  };

  // the team's finished tasks count towards opening stalls (from the next tick on)
  if (afterWork.market) afterWork.market = { ...afterWork.market, tasksDone: afterWork.market.tasksDone + work.finished.length };

  // the choir leaves the state in the tick that reaches its end
  if (afterWork.choir && nextTick >= afterWork.choir.endTick) delete afterWork.choir;
  // and so does La Befana
  if (afterWork.befana && afterWork.befana.endTick !== undefined && nextTick >= afterWork.befana.endTick) delete afterWork.befana;

  // how well the market is serving, and the crowd that follows it: the visitors drift
  // towards a target that grows with the service (gusts from events still apply first)
  // a market that is still waiting for its players draws nobody new
  const service = afterWork.market && !afterWork.market.open ? 0 : serviceScore(afterWork.Stalls, afterWork.SimTasks, afterWork.decorations);
  const state: SimState = {
    ...afterWork,
    service,
    // never fewer than the minimum at the end of a tick: the market stays alive
    // (a market that is not open yet has nobody at all)
    visitors:
      afterWork.market && !afterWork.market.open
        ? 0
        : Math.max(MIN_VISITORS, afterWork.visitors + visitorStep(afterWork.visitors, targetVisitors(service), afterWork.tick)),
  };

  return {
    state,
    record: {
      tick: state.tick,
      prev: previousState,
      next: state,
      events: [...events, ...levelUpEvents],
      createdTasks: tasks,
      finishedTasks: work.finished,
    },
  };
}
