# Design

## Context

Visitors are changed by `visitor_change` events (producer, weather, inputs). Stalls sell by the share formula; elves refill stalls. Nothing links the crowd to how well that goes. See proposal.md.

## Decisions

**1. A pure module for the rules.** `systems/market/Service.ts` exports `serviceScore(stalls, tasks)`, `targetVisitors(score)` and `visitorStep(visitors, target)` and the constants (`STOCK_WEIGHT` 0.7, `WAITING_WEIGHT` 0.3, `MIN_VISITORS` 5, `MAX_VISITORS` 60, `PULL` 0.2, `MAX_STEP` 4). Pure functions of plain data, so they are tested without a run and tuned in one place.

**2. The score is part of the state.** `SimState.service?: number`, set at the end of every tick. It is optional so the initial state of a seed does not change (it has no score until the first tick) and old recordings still fit. Having it in the frame lets the viewer show it with no copy of the formula.

**3. Where it happens in the tick.** After the workers have finished and been assigned, and the refills applied, so the score describes the state the next tick starts from. The drift uses that score and the visitors of the same state. Because the sales of the tick already used the visitors of this tick, the drift acts on the next tick's crowd.

**4. The waiting share.** A refill task is "waiting" when it has no assignee. The share is waiting tasks over the number of stalls, capped at 1 (several tasks for one stall are impossible, so this is at most 1 in practice).

**5. Only a pull, never a push down below the target.** The step is `sign(gap) × min(MAX_STEP, max(1, ceil(|gap| × PULL)))` for a non-zero gap. Above the target it removes visitors, but never takes the count below the target's value (the step is limited by the gap); below the target it adds. So the count cannot overshoot or fall under the minimum because of the drift.

**6. The cheer meter is five small stars.** Drawn with rectangles in the HUD under the guests panel; filled in proportion with a half star for halves (a star is lit when the score × 5 covers it, a partial one is dimmer).

## Risks / Trade-offs

- **Feedback loop.** More visitors empty stalls faster, which lowers the score, which lowers the visitors. That is the point (the elves' work matters), and the pull is slow enough to avoid flicker. A test runs 2000 ticks and checks the count stays between the minimum and the maximum plus a gust.
- **Numbers are guesses.** → One file; the debug controls make it easy to see the effect.
- **Debug "+10 visitors" is pulled back.** → Intended, and noted in the design.
