# Design

## Decisions

**1. Two switches in the sim, both inputs.** Today `open_market` opens the market and, in the same tick, the first stall (`openingEvents`). It becomes two steps. `open_market` only sets `market.open`; a new input `open_first_stall` releases the first stall by setting `market.started`. `stallsWanted` is 0 until `started` (`started` missing means started: an old day, or a start that does not wait, behaves as before). `createClosedMarket` sets `started: false`. The activity thresholds then count as today.

**2. A closed market has no visitors.** The visitor rule clamps to `MIN_VISITORS` at the least. While `market.open` is false it clamps to 0 instead, and a new closed day starts with 0 visitors. A market without a `market` record is unchanged.

**3. La Befana stays until sent away.** `befana_arrive` no longer carries a fixed stay. The `befana` record is `{ id, startTick, endTick? }`; she stays while `endTick` is missing. When the market opens, the loop sets `endTick = tick + BEFANA_LEAVE_TICKS` (15): she says goodbye and walks out. `call_befana` still works on its own (the test control) and then she leaves after the old `BEFANA_TICKS`, since no market opening follows. Old days have `endTick` and behave as before.

**4. The server decides, the sim records.** A small phase watcher in `apps/server` (`intro/phases.ts`) knows the ready set and asks the sim by inputs, once each:
- the last ready press: `call_befana`;
- every ready player has come to her and she has stayed `BEFANA_MIN_TICKS` (80), or `BRIEF_FALLBACK_TICKS` (300) since she arrived: `open_market`;
- every ready player has an elf and the market has been open `ELF_MIN_TICKS` (15), or `ELF_FALLBACK_TICKS` (300) since the market opened: `open_first_stall`.
"Has come to her" is a set in memory of the players whose `POST /api/brief` the server saw in this opening (a player with a brief from an earlier day must still come to her), "has an elf" a lookup in the avatar store; a returning player with an elf is done with the elf step at once, but the minimum times keep each step on screen for a while. The watcher is called when a ready press, a brief or an elf arrives, and once a second for the fallbacks. The fallbacks count the sim's ticks since the recorded start of the phase (the Befana record's `startTick`, and a new optional `market.openedTick`), so they follow the clock of the day. The ready set is in memory as today; after a restart in the middle of the intro the players press ready again, which is acceptable for a one-time event.

**5. The viewer: a hint, a click, no panel by itself.** `nextStep` loses the automatic "surprise" step. While she is here and the player has no brief, the viewer shows a hint bubble above her and a pointer cursor on her figure (hit box like Waldo's: her figure plus a margin). A click opens the existing surprise panel (offer, take, secret brief, continue). After the brief the player waits ("Waiting for the others ...") until the market is open, then the creator opens for a player with no elf (a player with an elf skips it), then the join guide as today. The scene draws a market that is open with no stalls like the closed one, now with visitors.

**6. Test controls.** "Open the market" opens it without a stall; a new "Open first stall" releases it; "Befana" is as today.

## Risks / Trade-offs

- **A player who never clicks her** holds the market until the fallback (5 minutes at one tick a second). The fallback is a constant, easy to change.
- **Restart in the intro.** The ready set is lost; a player's brief and elf survive in their stores, so pressing ready again is quick.
- **Two unarchived changes say something else.** `market-opening` and `befana-arrival` describe the old order; this change supersedes those parts and the three are reconciled at archive time.
- **Visitors at 0.** The first minutes show an empty plaza on purpose; the opening is the moment the crowd comes.
