## Context

The sim starts from `createInitialState`, which holds one test stall and one test worker; `runLive` accepts an `initialState`. Stalls are added by `stall_add` events (the debug button and the `add_stall` input). The scene gives stall number `i` of the state the slot `i`, and always draws slots 4 and 5 (the back stalls) open. Commits are kept in `state.tree`; finished tasks come back from the worker system in each tick (`work.finished`). The server already knows the number of players (`TREE_PLAYERS`, sent in `clock.tree.players`) and who has signed in.

## Goals / Non-Goals

**Goals:** a market that waits for its players and then grows with their work; every opening recorded; scene, control panel and state always telling the same story.

**Non-Goals:** la Befana as an event, closing stalls, per-stall content, an organizer button in production.

## Decisions

**1. The rule lives in the sim, from the state.** A small step at the start of the tick (after the producers, before the inputs are applied) computes `target = market.open ? 1 + count(thresholds <= activity) : 0` and emits one `stall_add` event, with `reason`, for each stall `market.opened` is behind, up to six (the number of slots). Activity is `sum of tree commits + market.tasksDone`. Alternatives: the server watching the state and sending `add_stall` inputs (spreads the rule over two programs and lets a slow tick skip a threshold), or the viewer deciding (breaks the replay rule). The thresholds come in as an optional `rules` value of `nextSimState`, default `[5, 15, 30, 50, 80]`; `runLive` passes it through; the server fills it from `MARKET_STALL_THRESHOLDS`.

**2. `market` is a counter record, not a flag.** `market?: { open: boolean; opened: number; tasksDone: number }`. `opened` counts the stalls the rule has opened, so a stall added by the debug button, or a stall a later change removes, never confuses the rule. A missing record means open (days recorded before this change; the default start).

**3. The ready state is the server's, the opening the sim's.** The server keeps the set of players who clicked (in memory: after a restart before the opening they click again, which is cheap; after the opening it does not matter, because `market.open` is in the day file). When the set reaches the players number the server pushes `open_market` once. Alternative: record each click as a sim input. Rejected: clicks are not part of the game, only their consequence is.

**4. One shared players setting.** `MARKET_PLAYERS` (1 to 8, default 4) is read once by `settings` and used by both the tree (`clock.tree.players`, unchanged shape) and the ready count; `TREE_PLAYERS` is honoured when `MARKET_PLAYERS` is not set, and the start line names which one was used. A wrong value stops the start, naming the setting, like the tree settings do.

**5. Closed start only when sign-in is on.** Without sign-in nobody can click, so the server, `main.ts` and the tests keep `createInitialState` (open). With sign-in on the server builds `createClosedMarket(seed)`: no stalls, `market: { open: false, opened: 0, tasksDone: 0 }`, and the same test worker rule as today. Alternative: a setting `MARKET_GATE=on`; rejected for now, one rule is easier to test and to explain.

**6. The intro and the waiting state are viewer-only.** `GET /api/ready` returns `{ needed, ready, you, open }` for the signed-in player; `POST /api/ready` (session, same origin, rate limited like the other player routes) marks the player and answers the same. The viewer shows the intro when `open` is false and `you` is false, the waiting text (and polls every 3 seconds) when `you` is true and `open` is false, and nothing once `open` is true. Order for a new player: intro, then the elf creator, then the join guide. The intro text is a few short pages in the viewer; it is not recorded.

**7. The back stalls follow the same rule as every other stall.** Slot `i` is open when the state has an `i`-th stall; otherwise it is drawn closed. The back stalls keep their own stargazer and cheese look when open, and need a closed version: if the atlas has none, the asset script gets one (shutters down on the same straight stall). The click-to-enter rule loses its exception: only open stalls can be entered.

## Risks / Trade-offs

- A player who never clicks keeps the market closed. Mitigation: the waiting text names how many are missing; the test controls can open it; production organizer button left for later.
- Thresholds are guesses. They are one setting, and activity counts commits (the work of the day) and finished tasks (the elves' work), so a quiet team still sees stalls open from the elves' work.
- Stalls opened earlier by the debug button count against nothing: `opened` only counts the rule's own stalls.
- Stock, tasks and visitors start from zero stalls: the existing minimum visitors and the service score with no stalls must be checked (the first task says how).

## Open Questions

- Whether to add a production "open now" button for organizers; the repository already has organizer logins for the tombola, which could be reused.
- The text and the number of pages of the intro (the first version is short and can be rewritten without touching the rest).
