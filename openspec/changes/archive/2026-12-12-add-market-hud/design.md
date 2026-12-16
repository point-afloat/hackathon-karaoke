# Design

## Decisions

**1. DOM layer, not canvas.** A `div#hud` sits over the canvas (same aspect box, `position: absolute`, `pointer-events: none` except on its elements) and is laid out in percentages of the scene, so it scales with the window. The canvas keeps drawing only the scene.

**2. Frames as border-image.** `build_assets.py` cuts the frames and icons of the UI sheet into `assets/ui/*.png` (scaled to 5 device pixels per logical pixel, hard edges, the shared palette): plate, title plate, laurels, message box, round button, square button, icon tile, and the icons (snowflake, briefcase, star, star lit, star dim, gear, coin). CSS uses `border-image: url(...) slice N fill / Npx` with `image-rendering: pixelated`. Without the files the elements get a plain border.

**3. One panel component.** A `Panel` opens a framed pop-up over the scene with a title and a close button, closes on Escape and on the button again, and holds one panel at a time. Content is plain DOM built by small functions per panel, so each is testable with a fake document.

**4. Cards from the state and the registry.** A pure function `cardsOf(workers, tasks, players, tick)` gives `{ id, name, avatar, subtitle, online }`; the subtitle comes from the worker's task (refill, polish, decorate, resting when stamina is below the cheapest effort, idle). The green dot means the worker is in the market and not leaving; the state has no notion of a player being online beyond that. The registry names the cards; without a name the card shows the short id.

**5. The registry lives in the server, not in the sim.** `PlayerRegistry` maps worker ids to `{ name, login? }`, filled by the hook route and the preferences route, kept in memory and rebuilt as players send events. It is not recorded and not secret. `GET /api/players` returns it.

**6. Preferences panel.** Lists the three task kinds as rows with up/down buttons for the order and a toggle "never", shows the coins and stamina of the player's character, and a Save that posts. Without sign-in the panel says to sign in.

**7. Moving, not rewriting.** The brief, tombola and debug code stay as they are and render into panel bodies instead of the page; only their mount points change.

## Risks / Trade-offs

- A larger layout change touching `viewer.ts` (504 lines): done in small groups, with the page working after each.
- Text in the DOM is not part of the canvas screenshot; screenshots for checks must include the layer (headless Chrome does).
- Avatars from GitHub need network on the viewer side; a missing picture falls back to the framed tile with the initial.
