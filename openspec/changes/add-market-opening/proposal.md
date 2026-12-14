## Why

Today the market starts with a stall already open and the two back stalls always look open, so the control panel (which lists the sim's stalls) and the scene disagree, and nothing marks the start of the day. For the live game the market should wait until all players are there, then grow with what the team does: a quiet team sees a small market, a busy one a full square.

## What Changes

- **A closed start.** A day started by the server with sign-in on begins with no stall at all: only the fortune teller's tent (la Befana) is open, and visitors stay at the minimum. The sim keeps a small `market` record: whether it is open, how many stalls it has opened, how many tasks the team has finished.
- **Ready button.** The first time a signed-in player opens the page they see a short intro (a few pages with Next) that ends in an "I'm ready" button. The button sends one request to the server. When as many players have clicked as the shared players setting allows (`MARKET_PLAYERS`, 1 to 8, default 4; `TREE_PLAYERS` still works as the old name), the server sends one `open_market` input. Until then the page says how many players are still missing.
- **The market opens.** `open_market` becomes a `market_open` event and the first stall opens in the same tick.
- **Stalls open with activity.** From then on a stall opens each time the team's activity (commits on the tree plus finished tasks) reaches the next threshold: 5, 15, 30, 50, 80 (configurable with `MARKET_STALL_THRESHOLDS`). Every opening is a recorded `stall_add` event with a reason. Nothing closes again.
- **Scene and control panel match.** The two back stalls are no longer always open: every slot is open only when the sim has a stall for it, and drawn closed otherwise (the back stalls keep their own look, with their shutters down). Clicking a closed stall still does nothing.
- **Local and test runs** (sign-in off, `main.ts`, tests) keep starting with the open market as today, so nothing there changes.
- **Organizer escape.** If a player never shows, the test-controls "Open the market" button (local test mode) and a restart with sign-in off are the ways out; a organizer button for production is out of scope for now (see design).

Out of scope: la Befana as an event (the choir-like one), per-stall pictures and interiors, closing stalls again, workers' modifiers, and any change to the tree. Players who join after the market has opened skip the waiting and only see the intro without a gate.

**Replay.** The opening is in the tick record: `market_open` and `stall_add` (reason `market_open` or `activity`) events, and the `market` record in each state. A viewer needs no sim code: it draws the stalls that are in the state and shows the waiting text when `market.open` is false. Days recorded before this change have no `market` record and mean "open".

## Capabilities

### New Capabilities
- `market-opening`: the closed start, the intro and ready button, the server's players setting and ready routes, the `open_market` input, and the rule that opens stalls with team activity.

### Modified Capabilities
- `market-scene`: the back stalls are drawn open only when a stall is in their slot, and entering them follows the same rule.
- `sim-input`: a new `open_market` input and the state it sets.

## Impact

- `packages/sim`: `SimState.market`, `open_market` input and `market_open` event, an opening step in the tick, a closed start function, `stall_add` gets a reason, `formatTick` lines.
- `apps/server`: ready routes, the shared players setting and the thresholds setting, building the closed start when sign-in is on, `clock` carries `players` already.
- `apps/viewer`: the intro and waiting pages, the back stalls drawn closed, the entering rule, the ticker text for opening.
- `apps/viewer/assets`: a closed look for the two back stalls if the atlas has none (checked in the first viewer task).
- Specs: `market-opening` (new), `market-scene`, `sim-input`.
