## Context

The choir is the model: an event that puts a small record in the state (`SimState.choir`), a viewer that walks extra figures from the recorded record and the clock, and no stored viewer state. `add-market-opening` adds a `market_open` event in the tick the market opens. Briefs are drawn by `POST /api/brief` (idempotent, session needed, owner-only) and shown in the brief panel; nothing of a brief may appear in the stream, snapshot or day file. The viewer opens panels one at a time through `setupPanels`; a new player's order is chained with callbacks on panel close.

## Goals / Non-Goals

**Goals:** a visible arrival at the opening; the draw of the briefs as a moment inside the story; no new server rule and no leak of briefs.

**Non-Goals:** sound, Mistral lines, hints, scheduled or repeated visits, per-player arrivals.

## Decisions

1. **The arrival is made by the opening, not by a producer or an input.** The step that opens the first stall (`openingEvents`) also emits `befana_arrive` in the same tick when `market.open` has just become true. So she comes exactly once per day and the day file shows when. Alternative: an `arrive_befana` input from the server. Rejected: the server would need to know that the market just opened; the sim already does.
2. **`SimState.befana?: { id, startTick, endTick }`**, set by the event, removed when the tick reaches `endTick` (like `choir`). About 90 ticks (about 90 seconds at one tick a second): ~15 s walking in, ~60 s standing, ~15 s walking out. The phases are a function of the tick, so a replay at another speed shows the same.
3. **She is a viewer figure, like a singer.** Her place is chased by `Walkers` (gate, then a spot in front of the tree that is clear of every solid, then the gate again), facing by `Facings`, sorted by her feet. Her calls are lines picked from a handwritten list by tick number (no randomness, so every viewer shows the same).
4. **The surprise panel is the viewer's, shown from the state.** While `befana` is in the state and in its standing phase, and the player is signed in and `GET /api/brief` says 404 (no brief yet), the panel "La Befana has a surprise for you" opens (it can be closed). Its button calls the existing `POST /api/brief` and shows the brief lines with Continue; Continue opens the elf creator (when the player has no avatar) and then the join guide, through the existing callbacks. A player who already has a brief goes straight on. No new server route, so no new way to leak.
5. **A late or missing arrival changes nothing for the briefs.** A player who reloads after she left, or whose page missed her, still has "Draw my secret brief" in the brief panel. The waiting player sees the badge from `add-market-opening` until the market opens, so the surprise panel appears as the market opens.
6. **Order for a new player:** intro, ready, wait, surprise, creator, guide, each step skipped when it does not apply (the intro only while the market is closed, the surprise only without a brief, the creator only without an avatar, the guide as before). `add-market-opening` currently says intro, creator, guide; this change replaces that order and the requirement is reconciled at archive time.
7. **Art.** Her sheet is delivered like the choir's (`assets/source/befana.png`, magenta background, cut by `build_assets.py`), with front, back, left and right poses and a calling pose. Until then a placeholder (an existing townsfolk figure) stands in; the code asks the atlas for `befana_*` and falls back, so the delivery is only an asset change.
8. **The fortune teller is her daughter** is text only: the tent's sign or fortune lines and `docs/design.md` are edited; no behaviour changes.

## Risks / Trade-offs

- A player who is slow to click misses the 90 seconds. Mitigation: the brief panel's button stays; her panel does not close by itself.
- The panel and the creator both want the screen. The chain opens one at a time, so a closed panel just moves on to the next.
- Placeholder art may be forgotten. The first viewer task lists the missing sprite names so it shows in the check.

## Open Questions

- Her look and the exact lines (a short list is written with the task, to be rewritten freely).
- Whether she should also hand out a second surprise later in the day (the design mentions hints that come with new feature creep). Not in this change.
