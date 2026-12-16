# Tasks

## 1. UI frames and icons

- [x] 1.1 Cut the UI sheet into `assets/ui/*.png` in `build_assets.py`, with a count check per kind of element, and serve `/assets/ui/<name>.png` from the server and the dev server. Verify: the script asserts the counts; static tests for the new route and for path traversal.

## 2. The HUD layer and the ticker

- [x] 2.1 Add the HUD layer, the top bar (clock, title with badge, tokens) and the bottom ticker with three round buttons, and stop drawing the old HUD on the canvas. Verify: pure tests for the texts (clock, tokens, last two messages); a screenshot shows the layer.
- [x] 2.2 Add the panel component and move the brief, riddle and tombola sections and the sign-in box into it. Verify: tests for open, close, Escape and one-at-a-time; the old behaviour of brief and tombola is unchanged.

## 3. Player cards

- [x] 3.1 Add the server's player registry and `GET /api/players`. Verify: server tests for events, preferences, names that are not logins, and no secrets.
- [x] 3.2 Add the cards: `cardsOf`, the avatars and the polling. Verify: tests for the subtitles and the fallback to the short id; a screenshot with four players.

## 4. Preferences panel and the gear

- [x] 4.1 Add the preferences panel and move the recording player and the test controls under the gear. Verify: tests for ordering, never, saving, the signed-out state and a refused save.

## 5. Check

- [x] 5.1 Run all packages, `openspec validate` and a screenshot of the finished page. Verify: all green and the page looks like the mockup.
