# Proposal

## Why

Beat 4 of the hackathon day: after lunch the numbers of a tombola are drawn in public. When a player's card completes a prize tier, the server writes an absurd amendment to their secret brief; everyone else sees only that a prize was won. You asked for an organizer button that draws the numbers.

## What Changes

- A tombola with the numbers 1 to 90. Each signed-in player gets one card of 15 distinct numbers in 3 rows of 5, made on first request with secure randomness.
- The organizer presses "Draw next number": the server draws a number that was not drawn yet and stores it. Organizers are GitHub logins in `ORGANIZER_GITHUB_USERS`. Nobody else can draw. After 90 numbers the button answers 409.
- Prize tiers follow the classic game: ambo (2 numbers of one row), terno (3), quaterna (4), cinquina (a full row of 5) and tombola (the whole card). Each tier is won once, by the player whose card reached it first (ties: the lower GitHub id).
- The ambo winner gets an amendment: one absurd change to their brief that can be built in 20 to 30 minutes, written for their brief by Claude on Bedrock (handwritten template when Bedrock is off or fails). Only that player can read it; everyone else sees "a sealed envelope flew to the stall of <login>". The other tiers are announced publicly with the winner's login; their effects (Commit-Taler, swapping and giving amendments, the golden ornament) are not part of this change.
- Public view `GET /api/tombola/public`: the drawn numbers in order and the prize list (tier, login, order of the draw). Player view `GET /api/tombola`: own card, marks, own prizes with the amendment text, and whether you are an organizer.
- The page shows the drawn numbers, the prizes, the player's card and amendment, and for organizers the button. It polls the public view every 5 seconds.

## Capabilities

### New Capabilities
- `tombola`: numbers, cards, tiers, prizes, amendments, routes.

### Modified Capabilities
- `bedrock-riddles`: the Converse call is shared, so Bedrock can also write amendments.
- `market-server`: the routes and the `TOMBOLA_DB` and `ORGANIZER_GITHUB_USERS` settings.
- `run-viewer`: the tombola panel.

## Impact

- Code: `apps/server/src/tombola/` (`card.ts`, `tiers.ts`, `store.ts`, `amendments.ts`, `routes.ts`), `briefs/bedrock.ts` (shared call), `server.ts`, `main.ts`; `apps/viewer` (`tombola.ts`, `index.html`, `viewer.ts`).
- No change to the sim, the recording or the day file. Tombola data lives in its own SQLite file (`TOMBOLA_DB`, default `out/tombola.db`).
- Amendment texts are private to their winner; the brief parts sent to Bedrock are the same as for riddles, never the login.

## Out of Scope

- The sealed envelope flying across the pixel scene, sounds, and pushing draws over the stream (the page polls).
- Effects of the other tiers (Commit-Taler, swapping or giving amendments, the golden ornament and crown), the zampognaro NPC, automatic or timed draws, undoing a draw, resetting the game.
- Players who have not opened the page before the draw: their card is made when they first ask, and its marks and prizes are worked out from all earlier draws, so it can win immediately.
