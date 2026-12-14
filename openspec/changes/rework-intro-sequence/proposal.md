# Proposal

## Why

The opening should be a small show with a clear order, and today it is not. Now the market opens with its first stall in the same moment La Befana arrives, a panel with the surprise pops up by itself, and the elf creator follows at once. Players do not see an empty, closed market first, they do not get to *take* their present from her, and the first stall appears before anyone has made an elf.

The order the organizer wants:

1. Everything is closed and there are no visitors.
2. When every player is ready, La Befana arrives and gives her speech. When she hands out the presents, each player clicks her to take their brief.
3. The market opens, still with every stall closed, and the visitors start to arrive. She says goodbye and leaves.
4. The players customise their elves.
5. The first stall opens.

## What Changes

- **A closed market has no visitors.** Until the market opens the crowd is empty, not even the minimum of five.
- **The last ready press calls La Befana, not the market.** The ready routes call her (`call_befana`); the market stays closed. She stays on the plaza until the market opens (no fixed 90 ticks any more).
- **Clicking her takes the brief.** While she is on the plaza and calling, every signed-in player (also one with a brief from an earlier day) sees a hint ("Click La Befana for your surprise") and a pointer over her; the click opens the surprise panel (the existing offer, take and secret brief). Nothing opens by itself. A returning player who already has a brief is counted as done.
- **The market opens when every ready player has their brief** (`open_market`): it is open, every stall is still closed, visitors arrive. A fallback opens it anyway a few minutes after she arrived, so one slow player cannot hold everyone. She says goodbye and leaves a few seconds after.
- **The creator opens when the market is open.** A player with no elf gets the elf creator then (with the name field), not before; the join guide follows it as today. A returning player with an elf is counted as done.
- **The first stall opens when every ready player has an elf** (`open_first_stall`), with a fallback a few minutes after the market opened. Then the other stalls open with the team's activity as today.
- **Recorded:** `call_befana`, `open_market` and the new `open_first_stall` are inputs that become events in the day file; the state gets one optional field. A state without it behaves as before, so old recordings stay valid.

## Capabilities

### New Capabilities
- `intro-sequence`: the order of the opening: closed and empty, La Befana, the market open with closed stalls, the elf creator, the first stall. It replaces the parts of `market-opening` and `befana-arrival` (changes not archived yet) that open the first stall together with the market and show the surprise panel by itself; `add-market-opening` and `add-befana-arrival` were edited to say the same, so the three agree.

### Modified Capabilities
- None in the archived specs. `market-opening` and `befana-arrival` are still change deltas; they were edited to match this change, so they can be archived in any order.

## Impact

- Code: `packages/sim` (`types/market.ts`, `types/simstate.ts`, `types/SimEvent.ts`, `input/SimInput.ts`, `input/inputsToEvents.ts`, `loop.ts`, `systems/events/EventSystem.ts`, visitors while closed), `apps/server` (`ready/routes.ts`, a small phase watcher, `briefs/routes.ts` and `avatars/routes.ts` report who is done, `debugActions.ts`), `apps/viewer` (`surprise.ts`, `befana.ts`, `draw.ts`, `viewer.ts`, `narrate.ts`, `debugPanel.ts`).
- Recording and replay: the Befana record loses its fixed end (`endTick` becomes optional, set when she is sent away), `MarketState` gains `started?` (the first stall is released), and there is one new event, `stall_release`. Everything else is existing events. An old day has `endTick` on Befana and no `started`, and replays as before. The server's orchestration (who is ready, who has a brief or an elf) lives in memory; only its decisions are recorded.
- Players are the ready set (the players setting, `MARKET_PLAYERS`, is how many must be ready).
- Privacy: nothing new leaves the machine. The briefs stay secret; the watcher learns only *whether* a player has a brief or an elf, never what is in it.

## Out of Scope

- Rewriting La Befana's lines (deferred by the organizer).
- Choosing the stall that opens first or the activity thresholds (unchanged).
- A player who joins after the market opened (they get the creator and their brief from the brief panel as today).
- Recording who took their brief when.
