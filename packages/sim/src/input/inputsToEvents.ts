import { createId } from "../rng";
import { makeChoirEvents, makeStallBoost, makeWeather, makeWorkerTreat } from "../systems/events/cozy";
import type { SimEvent } from "../types/SimEvent";
import { validPreferences } from "../types/taskKinds";
import { BEFANA_TICKS } from "../types/market";
import { STRIPES_TREAT_REASON, STRIPES_TREAT_TICKS } from "../types/stripes";
import { validBin } from "../types/tree";
import { whyNot, whyNotWorn } from "../goods/goods";
import { whyNoHint } from "../goods/hints";
import type { SimInput } from "./SimInput";
import type { SimState } from "../types/simstate";

// One event per input, in the order of the inputs, except inputs that are not valid (wishes
// with an unknown, repeated or contradicting kind, a commit with a bin outside the day, or a join of an elf that is already there), which make none. Ids are drawn from the rng.
// `state` is the state the tick starts from: a `choir` input needs its stalls and makes nothing while a choir is singing.
export function inputsToEvents(inputs: SimInput[], rng: () => number, state?: SimState): SimEvent[] {
  let choirMade = false;
  let stripesFound = state?.stripes !== undefined;
  return inputs.flatMap((input): SimEvent[] => {
    if (input.type === "choir") {
      if (choirMade || state?.choir) return []; // one at a time, also within a tick
      choirMade = true;
      return makeChoirEvents(rng, state?.Stalls ?? []);
    }
    if (input.type === "open_market") {
      // only a market that waits can be opened; an open one, or a state without a market record, says nothing
      return state?.market && !state.market.open ? [{ id: createId(rng), type: "market_open" }] : [];
    }
    if (input.type === "find_stripes") {
      if (stripesFound) return []; // once a day, and one find per tick
      stripesFound = true;
      const found: SimEvent[] = [{ id: createId(rng), type: "stripes_found", workerId: input.workerId }];
      if (state?.Workers.some((w) => w.id === input.workerId)) {
        found.push({ id: createId(rng), type: "worker_treat", workerId: input.workerId, reason: STRIPES_TREAT_REASON, durationTicks: STRIPES_TREAT_TICKS });
      }
      return found;
    }
    if (input.type === "buy_item") {
      // valid against the state the tick starts from; the event is checked again when it is applied (two buys in one tick)
      return state && !whyNot(state, input.workerId, input.stallId, input.itemId)
        ? [{ id: createId(rng), type: "item_buy", workerId: input.workerId, stallId: input.stallId, itemId: input.itemId }]
        : [];
    }
    if (input.type === "set_worn") {
      // valid against the state the tick starts from; the event is checked again when it is applied
      return state && !whyNotWorn(state, input.workerId, input.itemId)
        ? [{ id: createId(rng), type: "worn_set", workerId: input.workerId, itemId: input.itemId, on: input.on }]
        : [];
    }
    if (input.type === "buy_hint") {
      // valid against the state the tick starts from; the event is checked again when it is applied (two requests in one tick)
      return state && !whyNoHint(state, input.workerId) ? [{ id: createId(rng), type: "hint_buy", workerId: input.workerId }] : [];
    }
    if (input.type === "open_first_stall") {
      // only an open market whose first stall waits; anything else says nothing
      return state?.market?.open && state.market.started === false ? [{ id: createId(rng), type: "stall_release" }] : [];
    }
    if (input.type === "call_befana") {
      if (state?.befana) return [];
      return [{ id: createId(rng), type: "befana_arrive", ...(input.stay === "market" ? {} : { durationTicks: BEFANA_TICKS }) }];
    }
    const event = toEvent(input, rng); // drawn even when dropped below, so the rng stream stays what it was
    // a join for an elf that is already in the market (a hook sends one with every event) says nothing: no event, so no ticker line
    if (event?.type === "worker_join" && state?.Workers.some((w) => w.id === event.workerId)) return [];
    return event ? [event] : [];
  });
}

function toEvent(input: SimInput, rng: () => number): SimEvent | undefined {
  switch (input.type) {
    case "choir":
      return undefined; // handled in inputsToEvents
    case "open_market":
    case "open_first_stall":
    case "call_befana":
    case "find_stripes":
    case "buy_item":
    case "buy_hint":
    case "set_worn":
      return undefined; // handled in inputsToEvents (needs the state)
    case "worker_join":
      return { id: createId(rng), type: "worker_join", workerId: input.workerId };
    case "worker_release":
      return { id: createId(rng), type: "worker_release", workerId: input.workerId };
    case "visitor_change":
      return { id: createId(rng), type: "visitor_change", delta: input.delta };
    case "create_task":
      return { id: createId(rng), type: "task_create", stallId: input.stallId };
    case "add_stall":
      return input.stock === undefined
        ? { id: createId(rng), type: "stall_add" }
        : { id: createId(rng), type: "stall_add", stock: input.stock };
    case "boost_stall":
      return makeStallBoost(rng, input.stallId, input.reason);
    case "weather":
      return makeWeather(rng);
    case "treat_worker":
      return makeWorkerTreat(rng, input.workerId);
    case "set_preferences":
      return validPreferences(input.order, input.refused)
        ? { id: createId(rng), type: "preferences_set", workerId: input.workerId, order: [...input.order], refused: [...input.refused] }
        : undefined;
    case "commit":
      return validBin(input.bin) ? { id: createId(rng), type: "tree_light", workerId: input.workerId, bin: input.bin } : undefined;
    case "hang_ornament":
      return { id: createId(rng), type: "ornament_hang", workerId: input.workerId };
    default: {
      const unhandled: never = input;
      throw new Error("Unhandled input: " + JSON.stringify(unhandled));
    }
  }
}
