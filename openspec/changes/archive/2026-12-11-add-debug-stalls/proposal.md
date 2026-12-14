# Proposal

## Why

The sim starts with one stall, and the task producer makes at most one refill task per stall, so a test can never have more than one open task and the scene shows five closed slots. To try several tasks, several workers and a fuller plaza, the test mode needs a way to add stalls.

## What Changes

- A new sim input `add_stall` (with an optional starting stock) that becomes a `stall_add` event; applying it adds a stall to the state. The new stall is like the initial one (type "test", the same base attractiveness and maximum stock) and takes its id from the event.
- A debug action `add_stall` with an optional `stock` (a whole number from 0 to the maximum stock), so a stall can start low and make its own refill task.
- Two buttons in the test controls panel: "Add stall" (full) and "Add low stall" (stock 10).
- The scene already draws stalls in order in six slots and says how many do not fit.

## Capabilities

### New Capabilities
<!-- None. -->

### Modified Capabilities
- `sim-input`: an input that adds a stall.
- `market-server`: the debug action.
- `run-viewer`: the buttons.

## Impact

- Code: `packages/sim` (`SimInput`, `inputsToEvents`, `SimEvent`, `EventSystem`, `formatTick`), `apps/server` (`debugActions.ts`), `apps/viewer` (`narrate.ts`, `debugPanel.ts`, `index.html`, `viewer.ts`).
- Adds one case to the sim's event handling; no existing case, producer or rule changes. A tick without the input is unchanged.
- Recording and replay: the input is an event in the frames like the others, so a replay shows the stall appearing. Frame shape and `SCHEMA_VERSION` do not change.

## Out of Scope

- Removing or editing stalls, other stall types, and a limit of stalls other than the one the debug action keeps (see design).
- Making stalls part of the real day's rules.
