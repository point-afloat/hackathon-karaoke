# Tasks

## 1. The sim

- [x] 1.1 `MarketState.started?` and `market.openedTick?`; `createClosedMarket` has `started: false`; `stallsWanted` is 0 until started (missing means started); input `open_first_stall` and event `stall_release` with the opening of the first stall; `open_market` only opens. A closed market has 0 visitors and starts with 0. Verify: `npx vitest run` and `npx tsc --noEmit` in `packages/sim` pass, with tests for a closed day with 0 visitors, an opened market with no stall, the first stall on `open_first_stall`, activity before it opening nothing, an old state without `started`, and the activity thresholds after it.
- [x] 1.2 La Befana stays until sent away: `befana.endTick` optional, set when the market opens (`tick + BEFANA_LEAVE_TICKS`); `call_befana` on its own keeps the old stay. Verify: the same commands pass, with tests for her staying 1000 ticks with no end, leaving after the market opens, the lone `call_befana` leaving after `BEFANA_TICKS`, and an old record with an end tick.

## 2. The server

- [x] 2.1 The ready routes call La Befana at the last press instead of opening the market; `intro/phases.ts` watches the ready set, the brief store and the avatar store and sends `open_market` and `open_first_stall` once each, with the fallbacks in sim ticks. Sensitive (it reads who has a brief): stop after this task. Verify: `npx vitest run` and `npx tsc --noEmit` in `apps/server` pass, with tests for the last ready press, all briefs in, one brief missing then the fallback, all elves in, returning players done at once, each input sent only once, and the watcher answering only yes or no about a brief, never its content.
- [x] 2.2 Debug actions: `open_market` opens only, new `open_first_stall`. Verify: the same commands pass, with the actions parsed and rejected when malformed.

## 3. The viewer

- [x] 3.1 The surprise chain without the automatic panel: a hint bubble above her and a pointer on her figure while she is here and the player has no brief; a click opens the surprise panel; then wait for the market to open; then the creator for a player with no elf; then the guide. Verify: `npx vitest run` and `npx tsc --noEmit` in `apps/viewer` pass, with tests for `nextStep` in each situation (no panel by itself, waiting, creator after opening, returning player), the hit box on her figure and the hint; plus screenshots of her with the hint, of the panel after the click, and of the open market with closed stalls and visitors.
- [x] 3.2 The scene and the text: an open market with no stalls draws like the closed one; narration lines for the opening and the first stall; the test controls "Open the market" and "Open first stall". Verify: the same commands pass, with tests and a screenshot of the test controls.

## 4. Check

- [x] 4.1 Run the whole order on a test server with two signed-in test players: ready, she arrives, both click her, the market opens with no stall, both save an elf, the first stall opens. Sync the specs, run `openspec validate --specs` and all packages. Verify: all green and the order seen in the screenshots.
