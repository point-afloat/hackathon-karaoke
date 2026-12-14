## Why

When the market opens, nothing in the scene tells the players that the day has begun, and the secret briefs are drawn from a button hidden in a panel. La Befana, who is no longer the fortune teller (the tent now belongs to her daughter), should come to the market and tell everyone to get their surprises. That makes the opening a moment, and it moves each player's brief into the story.

## What Changes

- **La Befana arrives.** In the tick that opens the market, a `befana_arrive` event is recorded and the state gets `befana: { id, startTick, endTick }` for about 90 ticks (a constant). She walks in through the gate, stands in front of the tree and calls out; at the end she walks out again. She is an extra figure, like the choir's singers: viewer state that walks, drawn only from the recorded event and the clock.
- **The surprise.** While she stands there, every signed-in player without a brief gets a panel "La Befana has a surprise for you" with a "Take my surprise" button. It uses the existing `POST /api/brief` (idempotent, owner-only) and shows the brief with a Continue button. A player who missed her, or who reloads later, still has the draw button in the brief panel as today.
- **The order for a new player** becomes: intro, ready, (waiting until the market opens), La Befana's surprise, elf creator, join guide. The ready click itself stays as planned in `add-market-opening`.
- **Her words** are a short handwritten list shown in the ticker and in the panel; they come from the viewer and are not recorded. Mistral-written lines, hints on briefs and the "feature creep" of the design are out of scope.
- **The fortune teller** is her daughter: the text of the tent and `docs/design.md` say so (a line of text, no behaviour).
- **Art.** She needs her own figure (walking and standing poses). Until a sheet is delivered (`assets/source/befana.png`, cut like the choir sheet), the viewer draws a placeholder figure so the rest can be built and tested.

Out of scope: sound, Mistral, hints, a Befana for other days, per-player arrivals, anything that changes who gets which brief, and the tent interior.

**Replay.** `befana_arrive` is an event in the tick record and `befana` is an optional field of the state, so a viewer needs no sim code and a day recorded before this change simply has no Befana. The brief texts are never recorded (the secret-briefs rule stays: nothing of a brief is in the stream, the snapshot or the day file).

## Capabilities

### New Capabilities
- `befana-arrival`: the arrival event and its state, how she is drawn and what she says, the panel that hands out the briefs, and the order for a new player.

### Modified Capabilities
<!-- none: the order for a new player lives in the new capability until add-market-opening is archived -->

## Impact

- `packages/sim`: `SimState.befana`, the `befana_arrive` event made by the opening step, its end in the loop, `formatTick`.
- `apps/viewer`: reading `befana`, her walker and phases, drawing, the surprise panel, the new order, narration, a placeholder sprite.
- `apps/viewer/assets`: her sheet and the atlas cut (when delivered).
- `apps/server`: nothing new; `POST /api/brief` is used as it is. The test controls get a "Befana" button.
- Depends on `add-market-opening` (the opening is what makes her come). Its requirement on the order of the intro, creator and guide is superseded here and should be reconciled when both are archived.
