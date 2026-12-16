# Proposal

## Why

The scene now looks like your mockup, but the page around it is still loose boxes and the old drawn HUD (plain rectangles, monospace text). You want the HUD of the mockup: a clock plate, the title plate, a token counter, player cards, a message ticker with three round buttons, and the panels (brief, tombola, preferences, dashboard) behind those buttons. The new task rules also need a place where players set their preferences.

## What Changes

- **The HUD becomes an HTML layer over the canvas**, not drawn on it. Panels, text and buttons are real elements (so forms, focus and clicks work, and text stays sharp); the frames come from your UI sheet, cut into images and used as pixel-art borders (`border-image`).
- **Top bar.** A clock plate with the snowflake (date and time of the shown tick), the title plate "LE SOUK-MERCATINO" with the laurels and a "Day 1 / Hackathon" badge, and a token counter with the coin: the team's total coins, from the workers in the state.
- **Player cards on the right.** One per worker: avatar, name, a subtitle that says what the elf is doing right now (for example "refilling", "resting", "idle"), and a green dot while the player is online. The subtitle never says anything about a brief or product.
- **Bottom ticker.** The message box with the last two lines (the old narration), and three round buttons: briefcase (brief and riddles), star (tombola), gear (preferences and, when it is on, the test controls).
- **Pop-up panels** open over the scene: Brief and riddles, Tombola, and a new **Preferences** panel (rank and refuse task kinds, see coins and stamina, using `GET` and `POST /api/preferences`). The sign-in box becomes a small element in the clock area. The old loose sections move into the panels; the recording player (play, scrubber, tables) moves under the gear.
- **Names for the cards.** The server keeps a registry of player names (from hook events and from signed-in players) and serves it at `GET /api/players` (worker id, name, avatar address `https://github.com/<login>.png`). The viewer asks every 10 seconds. Replays of a recorded day show short ids, since a recording has no names.
- **The old drawn HUD goes**: the boxes at the top, the message box and the "stalls not shown" note on the canvas are replaced by the layer.

## Capabilities

### New Capabilities
- `market-hud`: the HUD layer, cards, ticker, buttons and panels.

### Modified Capabilities
- `market-server`: the players registry endpoint.
- `market-scene`: the canvas no longer draws the HUD.

## Impact

- Code: `apps/viewer` (index.html, a new `hud/` folder, `viewer.ts`, `draw.ts`), `apps/viewer/assets/build_assets.py` (UI frames and icons), `apps/server` (registry, route).
- Recordings and the sim are unchanged.
- The page keeps working without the UI images or without sign-in: plain borders and no preferences button.

## Out of Scope

- A bundled pixel font (monospace for now; a font can be added later), sound, animations of the HUD.
- Spending coins in a shop.
- The visitor-help task type (its own change).
- Per-player avatars other than the GitHub picture; no secrets leave the server.

## Assumptions to confirm

- Card subtitle: the current activity, not a title like "Project Lead". Shown to everyone.
- Avatars come straight from `github.com/<login>.png` in the viewer's browser (public pictures; GitHub learns that someone looked at them).
- "Day 1 / Hackathon" is a fixed label from a setting (`DAY_LABEL`), default "Day 1 / Hackathon".
