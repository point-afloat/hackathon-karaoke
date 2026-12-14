# Design

## Decisions

**1. Rates as constants, logic untouched.** `VISITOR_CHANGE_CHANCE` and `MAX_VISITOR_STEP` are new exports of `VisitorChangeProducer.ts`; the three cozy chances keep their names. Every seeded test still passes, so no behaviour other than the rates changed.

**2. Low sign only.** `drawStallMarks` draws the low-stock sign and nothing else, so a healthy stall is quiet and a stall that needs help stands out. The drawn-from-rectangles fallback still shows goods on its counter.

**3. Slower viewer.** The wander speeds of `visitorPosition` are halved and `Walkers` default to 18 pixels a second; bob frequencies are halved. The tests of where visitors may stand do not depend on speed.

## Risks / Trade-offs

- **A calmer market has fewer visible changes.** The rates are first guesses and can be raised again in the constants.
