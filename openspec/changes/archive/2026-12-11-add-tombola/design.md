# Design

## Context

Sign-in (session with GitHub id and login), SQLite and the Bedrock call exist. The sim and the day file are untouched. See proposal.md for scope and the defaults I chose (the tier rules and the ambo-only amendment follow the brief's list; the rest is out of scope).

## Decisions

**1. Pure core.** `card.ts`: `makeCard(random)` (15 distinct numbers from 1..90, 3 rows of 5, each row sorted). `tiers.ts`: `reachedAt(card, draws)` gives, per tier, the 1-based draw number at which the card first reached it (rows: max marks in one row at 2/3/4/5; tombola: 15). `decideAwards(cards, draws, awarded)` returns the new awards: for each tier not yet awarded, the card with the smallest reach (ties: lower id).

**2. Store.** Its own SQLite file with tables `draws(seq primary key, number unique, drawn_at)`, `cards(user_id primary key, login, numbers)`, `awards(tier primary key, user_id, login, seq, amendment)`. `awards.tier` as primary key makes "once per tier" a database rule. A `busy_timeout` is set.

**3. One draw at a time.** The routes keep a promise chain (a mutex): draw, store, evaluate awards, write amendments, all inside one turn. Because evaluation also runs when a card is made, card creation uses the same chain.

**4. Draw order and randomness.** The number is picked from the not-yet-drawn list with `crypto.randomInt`, so no seed can predict it.

**5. Amendments.** `amendments.ts` holds a handwritten list (at least 10 absurd, 20-to-30-minute changes) and `makeAmendmentMaker(bedrock?)`: Bedrock when configured (JSON `{ "amendment": "..." }` through the shared `askClaude`), checked for length, else a list entry picked with secure randomness. The wait for Bedrock is at most 8 seconds (the call's own timeout), after which the list is used, so the organizer's button never hangs long.

**6. Views.** Public: draws (numbers in order) and awards without amendments. Player: card, marks, own awards with amendment, `organizer` flag. Organizer check: lowercase login in the set from `ORGANIZER_GITHUB_USERS`; invalid or empty entries are dropped.

**7. Viewer.** A panel built from DOM calls with `textContent`; it polls the public view every 5 seconds and the player view when signed in; the organizer button posts and refreshes.

## Risks / Trade-offs

- **A new card can win at once.** Accepted and documented; it keeps the rules simple and fair by draw order.
- **The organizer waits for Bedrock on an ambo draw.** Bounded to 8 seconds, then the list.
- **A restart during a draw.** The draw row is written before awards; awards are recomputed on the next draw or card creation, so nothing is lost, but an amendment may be written a draw late.
