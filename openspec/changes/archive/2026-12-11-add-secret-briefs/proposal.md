# Proposal

## Why

Beat 2 of the hackathon day: every player draws a secret, absurd brief that only they can see, and their closed stall shows a cryptic riddle about it. This change adds the draw, the private storage and the riddles. The tombola amendments and the grand openings build on it later.

## What Changes

- A brief is drawn from handwritten parts: a product, an audience, a silly twist and two or three mandatory articles. Drawing uses cryptographically secure randomness on the server, not the sim's seeded generator, so a brief cannot be predicted from the seed.
- A brief belongs to a signed-in player (the GitHub id) and is drawn once: asking again returns the same brief.
- Briefs are stored on the server in a SQLite file (`node:sqlite`, built into Node 26), configured by `BRIEFS_DB`.
- A riddle is made for each brief from handwritten hint lines of the drawn parts, in a template. It never contains the text of the parts.
- `GET /api/brief` returns the signed-in player's own brief (404 if not drawn yet); `POST /api/brief` draws it. `GET /api/riddles` returns the riddles of all drawn briefs with the owner's login, and nothing else.
- The viewer shows a "Draw my secret brief" button and, after drawing, the player's own brief; and a list "Closed stalls" with every player's riddle.
- Everything is off unless sign-in is on.

## Capabilities

### New Capabilities
- `secret-briefs`: parts, drawing, storage, riddles and the three routes.

### Modified Capabilities
- `market-server`: the routes and the `BRIEFS_DB` setting.
- `run-viewer`: the brief panel and the riddle list.

## Impact

- Code: `apps/server` (new `briefs/` module: `parts.ts`, `draw.ts`, `riddle.ts`, `store.ts`, `routes.ts`; `server.ts`, `main.ts`), `apps/viewer` (`briefs.ts`, `index.html`, `viewer.ts`).
- No change to the sim, the recording or the day file. Briefs are never written to a frame, the stream, the snapshot or the console.
- Data: a new SQLite file with one table. Secrecy rests on the server: only the owner's session can read a brief.

## Out of Scope

- Generating briefs or riddles with Claude on Bedrock: the next change, behind the same riddle interface. This change ships the handwritten template version that also serves as its fallback.
- Drawing the riddle onto the stall in the pixel scene (it is a list in the page for now), the tombola and amendments, the fortune teller's use of the brief, the grand openings, and an organizer view of all briefs.
- Re-drawing, editing or deleting a brief, and backups of the database file.
