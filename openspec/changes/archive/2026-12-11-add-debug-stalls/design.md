# Design

## Context

See proposal.md. The initial stall comes from `createInitialState`; stalls are updated by `StallSystem`; the scene draws the stalls of the state in order.

## Decisions

**1. The stall values come from one place.** The initial stall's constants (type, base attractiveness, maximum stock) are exported from `loop.ts` as `TEST_STALL` and used by both `createInitialState` and the new event case, so a stall added by input is the same kind as the first one. `createInitialState` keeps drawing its ids from the same rng in the same order, so existing seeds give the same states.

**2. The event carries the stock, the id is the event's id.** `stall_add { stock? }`. Applying clamps the stock to 0..max.

**3. `EventSystem` stays free of `loop.ts` imports.** `TEST_STALL` is declared in a small `types/testStall.ts` and imported by both, to avoid a cycle.

**4. No limit.** Neither the sim nor the debug action limits the number of stalls. The scene shows six and says how many are hidden, and a test run adds stalls by hand, so unbounded growth is not a risk worth code.

## Risks

- Changing `createInitialState` for the shared constants. → A test compares the initial state of several seeds before and after (kept as a literal expectation of the first stall's values) and all existing tests must pass.
