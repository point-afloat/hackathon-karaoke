import type { SimEvent } from "../../types/SimEvent";
import type { SimContext } from "../../types/SimContext";
import type { EventProducer } from "./EventProducers/EventProducer";
import type { SimState } from "../../types/simstate";
import { BEFANA_LEAVE_TICKS } from "../../types/market";
import { boughtCount, goodById, whyNot, whyNotWorn } from "../../goods/goods";
import { HINT_PRICE, whyNoHint } from "../../goods/hints";
import { STAMINA_MAX } from "../../types/taskKinds";
import { TEST_STALL } from "../../types/testStall";
import { EMPTY_TREE, MAX_ORNAMENTS } from "../../types/tree";
import { REFILL_TICKS } from "../tasks/TaskProducers/StallTaskProducer";
import { STARTING_COINS } from "../../goods/hints";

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

  applyEvents(state: SimState, events: SimEvent[]): SimState {
    let next = state;
    for (const event of events) {

      switch (event.type) {
        case "visitor_change":
          const newVisitors = Math.max(next.visitors + event.delta, 0);
          next = { ...next, visitors: newVisitors };
          break;

        case "worker_join":
          // a join for an id that is already in the market changes nothing; a new elf starts with its first coins
          if (!next.Workers.some((w) => w.id === event.workerId)) {
            next = { ...next, Workers: [...next.Workers, { id: event.workerId, coins: STARTING_COINS }] };
          }
          break;

        case "preferences_set":
          // replaces the wishes of a worker that exists; an unknown worker changes nothing
          if (next.Workers.some((w) => w.id === event.workerId)) {
            next = {
              ...next,
              Workers: next.Workers.map((w) =>
                w.id === event.workerId
                  ? { ...w, preferences: { order: [...event.order], refused: [...event.refused] } }
                  : w,
              ),
            };
          }
          break;

        case "worker_release":
          // mark the worker; WorkerSystem removes it once it has no task left.
          // An unknown id, or a worker that is already marked, changes nothing.
          if (next.Workers.some((w) => w.id === event.workerId && !w.releasing)) {
            next = {
              ...next,
              Workers: next.Workers.map((w) =>
                w.id === event.workerId ? { ...w, releasing: true } : w,
              ),
            };
          }
          break;

        case "task_create":
          // only for a stall that exists and has no open refill task yet
          if (
            next.Stalls.some((s) => s.id === event.stallId) &&
            !next.SimTasks.some((t) => t.type === "refill" && t.stallId === event.stallId)
          ) {
            next = {
              ...next,
              SimTasks: [
                ...next.SimTasks,
                { id: event.id, type: "refill", stallId: event.stallId, ticksToFinish: REFILL_TICKS },
              ],
            };
          }
          break;

        case "market_open":
          if (next.market && !next.market.open) {
            next = { ...next, market: { ...next.market, open: true, openedTick: next.tick } };
            // she says goodbye: a visit that stayed until the market opened ends a little later
            if (next.befana && next.befana.endTick === undefined) next = { ...next, befana: { ...next.befana, endTick: next.tick + BEFANA_LEAVE_TICKS } };
          }
          break;

        case "stall_release":
          if (next.market?.open && next.market.started === false) next = { ...next, market: { ...next.market, started: true } };
          break;

        case "stall_add": {
          const max = TEST_STALL.maxStock;
          const stock = Math.min(Math.max(event.stock ?? max, 0), max);
          next = {
            ...next,
            Stalls: [
              ...next.Stalls,
              {
                id: event.id,
                type: TEST_STALL.type,
                baseAttractiveness: TEST_STALL.baseAttractiveness,
                stock,
                maxStock: max,
                modifiers: [],
              },
            ],
            // a stall the opening rule opened is counted; one added by hand is not
            ...(event.reason && next.market ? { market: { ...next.market, opened: next.market.opened + 1 } } : {}),
          };
          break;
        }

        case "stall_boost":
          // a modifier that is active for durationTicks, counting this tick
          if (next.Stalls.some((s) => s.id === event.stallId)) {
            const modifier = { factor: event.factor, expiresAtTick: next.tick + event.durationTicks, reason: event.reason };
            next = {
              ...next,
              Stalls: next.Stalls.map((s) =>
                s.id === event.stallId ? { ...s, modifiers: [...s.modifiers, modifier] } : s,
              ),
            };
          }
          break;

        case "weather":
          next = { ...next, visitors: next.visitors + event.delta };
          break;

        case "choir":
          // one choir at a time: a second event changes nothing
          if (!next.choir) {
            next = {
              ...next,
              visitors: next.visitors + event.delta,
              choir: { id: event.id, startTick: next.tick, endTick: next.tick + event.durationTicks },
            };
          }
          break;

        case "stripes_found":
          // once: the first find stays
          if (!next.stripes) next = { ...next, stripes: { foundBy: event.workerId, tick: next.tick } };
          break;

        case "befana_arrive":
          // once: a second arrival while she is there changes nothing
          if (!next.befana) next = { ...next, befana: { id: event.id, startTick: next.tick, ...(event.durationTicks !== undefined ? { endTick: next.tick + event.durationTicks } : {}) } };
          break;

        case "worker_treat":
          if (next.Workers.some((w) => w.id === event.workerId)) {
            next = {
              ...next,
              Workers: next.Workers.map((w) =>
                w.id === event.workerId ? { ...w, treatUntilTick: next.tick + event.durationTicks } : w,
              ),
            };
          }
          break;

        case "tree_light": {
          // one more commit for this worker in this bin; a new worker goes to the end of the order
          const tree = next.tree ?? EMPTY_TREE;
          const own = tree.commits[event.workerId] ?? {};
          next = {
            ...next,
            tree: {
              ...tree,
              commits: { ...tree.commits, [event.workerId]: { ...own, [event.bin]: (own[event.bin] ?? 0) + 1 } },
            },
          };
          break;
        }

        case "ornament_hang": {
          // the newest MAX_ORNAMENTS stay; the oldest leaves first
          const tree = next.tree ?? EMPTY_TREE;
          next = { ...next, tree: { ...tree, ornaments: [...tree.ornaments, event.workerId].slice(-MAX_ORNAMENTS) } };
          break;
        }

        case "item_buy": {
          // checked again against the state as it is now: an earlier event of this tick may have spent the coins or the stock
          const good = goodById(event.itemId);
          if (!good || whyNot(next, event.workerId, event.stallId, event.itemId)) break;
          const tick = next.tick;
          next = {
            ...next,
            Stalls: next.Stalls.map((st) => (st.id === event.stallId ? { ...st, stock: st.stock - (good.stockUse ?? 1) } : st)),
            Workers: next.Workers.map((w) => {
              if (w.id !== event.workerId) return w;
              const paid = { ...w, coins: (w.coins ?? 0) - good.price, bought: { ...w.bought, [good.id]: boughtCount(w.bought, good.id) + 1 } };
              if (good.kind === "cosmetic") return { ...paid, wears: [...(w.wears ?? []), good.id] };
              const cheered = { ...paid, stamina: Math.min(STAMINA_MAX, (w.stamina ?? STAMINA_MAX) + good.staminaNow), ...(good.hasteTicks !== undefined ? { treatUntilTick: Math.max(w.treatUntilTick ?? 0, tick + good.hasteTicks) } : {}) };
              if (good.sluggishTicks === undefined || good.sluggishFactor === undefined) return cheered;
              // never shorter than an effect that is still running
              return { ...cheered, sluggishUntilTick: Math.max(w.sluggishUntilTick ?? 0, tick + good.sluggishTicks), sluggishFactor: good.sluggishFactor };
            }),
          };
          break;
        }

        case "worn_set":
          // checked again against the state as it is now
          if (whyNotWorn(next, event.workerId, event.itemId)) break;
          next = {
            ...next,
            Workers: next.Workers.map((w) => {
              if (w.id !== event.workerId) return w;
              const worn = w.wears ?? [];
              if (event.on) return worn.includes(event.itemId) ? w : { ...w, wears: [...worn, event.itemId] };
              return { ...w, wears: worn.filter((id) => id !== event.itemId) };
            }),
          };
          break;

        case "hint_buy":
          // checked again against the state as it is now: an earlier event of this tick may have spent the coins or the last hint
          if (whyNoHint(next, event.workerId)) break;
          next = {
            ...next,
            Workers: next.Workers.map((w) => (w.id === event.workerId ? { ...w, coins: (w.coins ?? 0) - HINT_PRICE, hints: (w.hints ?? 0) + 1 } : w)),
          };
          break;

        case "worker_level_up":
          // made by the worker system and already in the state: nothing to apply
          break;

        default: {
          const unhandled: never = event;
          throw new Error("Unhandled event: " + JSON.stringify(unhandled));
        }
      }
    }
    return next;

  }

}
