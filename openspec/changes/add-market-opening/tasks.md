# Tasks

> Reconstructed after a data loss: the original task list could not be recovered, so this lists the work the change describes, with its state as last known (everything done except the final check).

## 1. Sim

- [x] 1.1 `MarketState` (open, opened, tasksDone) and the `open_market` input that opens a waiting market; the opening rule opens one stall per threshold of team activity.
- [x] 1.2 The `market_open` event and stall events in the tick record; the closed market has no visitors and its stalls stay closed.

## 2. Server

- [x] 2.1 The ready button route and the waiting state; the organizer and debug actions can open the market.
- [x] 2.2 The market settings (`MARKET_PLAYERS`, `MARKET_STALL_THRESHOLDS`) and their start message.

## 3. Viewer

- [x] 3.1 The closed-stall scene and the opening ticker line; the ready box.

## 4. Check

- [x] 4.1 Sync the specs, run `openspec validate --specs`, and the tests and type checks of every package.
