import type { SimInput } from "../../../../packages/sim/src/input/SimInput";
import type { SimState } from "../../../../packages/sim/src/types/simstate";

// The opening of a day, in order: everyone is ready, La Befana comes and hands out the briefs, the market opens (every stall still
// closed), the players make their elves, the first stall opens. The sim does each step when it gets the input; this watcher decides when to
// send it, once each, looking at the sim's state and at who is done. It lives in memory only: what it decided is in the recorded day.

// How long, from her arrival, La Befana waits for the players to take their briefs: she starts handing them out at tick 30 and the market
// opens at tick 50 at the latest (a player who has not taken theirs by then draws one from the brief panel). In ticks, about a second each.
export const BRIEF_FALLBACK_TICKS = 50;
export const ELF_FALLBACK_TICKS = 300;
// And how long each step lasts at least, even when everyone is done at once (players with a brief and an elf from an earlier day): she
// walks in and calls for a while, and the elves can be changed before the first stall opens.
// (she walks in and calls for 30 ticks, then hands the surprises out)
export const BEFANA_MIN_TICKS = 30;
export const ELF_MIN_TICKS = 15;

export type PhaseDeps = {
  // How many players must press "ready", and the ids (GitHub user ids) of those who did.
  needed: number;
  readyIds: () => number[];
  // Only whether the player has asked La Befana for their surprise in this opening, never what is in it.
  hasBrief: (userId: number) => boolean;
  hasElf: (userId: number) => boolean;
  state: () => SimState;
  push: (input: SimInput) => void;
};

// `state` is the state just after a tick when the sim says so, otherwise the live one.
export type Phases = { check(state?: SimState): void };

export function createPhases(deps: PhaseDeps): Phases {
  let called = false;
  let opened = false;
  let released = false;

  const allDone = (done: (id: number) => boolean): boolean => {
    const ids = deps.readyIds();
    return ids.length > 0 && ids.every(done);
  };

  return {
    check(given) {
      const state = given ?? deps.state();
      const market = state.market;
      // a day without a waiting market (no sign-in, or an old one) has no opening to run
      if (!market) return;

      if (!called && !market.open && !state.befana && deps.readyIds().length >= deps.needed) {
        called = true;
        deps.push({ type: "call_befana", stay: "market" });
      }

      if (!opened && !market.open && state.befana && state.befana.endTick === undefined) {
        const waited = state.tick - state.befana.startTick;
        if ((allDone(deps.hasBrief) && waited >= BEFANA_MIN_TICKS) || waited >= BRIEF_FALLBACK_TICKS) {
          opened = true;
          deps.push({ type: "open_market" });
        }
      }

      // after the market is open (also one found open after a restart, whose ready set is empty: the wait decides)
      if (!released && market.open && market.started === false) {
        const waited = state.tick - (market.openedTick ?? state.tick);
        if ((allDone(deps.hasElf) && waited >= ELF_MIN_TICKS) || waited >= ELF_FALLBACK_TICKS) {
          released = true;
          deps.push({ type: "open_first_stall" });
        }
      }
    },
  };
}
