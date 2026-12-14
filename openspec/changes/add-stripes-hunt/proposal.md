## Why

The man in the striped hat walks the plaza once the market is busy (a third named townie, like Howl and Sophie) and nothing happens when you click him. Finding him should be a small event: a line in the ticker, a red circle with sparkles, and a reward for the finder's elf.

## What Changes

- **Finding him.** A signed-in player clicks the man in the striped hat on the plaza. The viewer asks the server (`POST /api/stripes`); the server queues a `find_stripes` input for that player's elf. Only the first one of the day counts.
- **Recorded.** The sim makes one `stripes_found` event and sets `SimState.stripes = { foundBy, tick }`. With it, the finder's elf gets a treat (the existing `worker_treat` event: works twice as fast and glows) of 300 ticks (five minutes at one tick a second), reason `stripes_found`. When the finder has no elf in the market, the find still counts, without the treat.
- **Once per day.** After he is found, no viewer draws him any more (he walks to the gate and leaves) and no second find is possible. A restart resumes the day with the state, so it stays found.
- **What everyone sees** (from the recorded event, so on every viewer and in replays): the ticker line "<name> found Waldo!", a hand-drawn red circle around him with a burst of sparkles for a few seconds, and a little hop before he walks off. The viewer draws the circle where its own figure stands.
- **Rules of the click.** Signed-in players only (with sign-in off the click does nothing), same-origin, rate-limited per player like `/api/ready`. The viewer's click area is his figure plus a little margin; a miss does nothing.

Out of scope: more than one hidden character, a token reward, sound, a click on him before the market is open (he is not in the picture then), making him appear at set times.

**Replay.** `stripes_found` is in the tick record and `stripes` is an optional field of the state, so a viewer needs no sim code and old days simply have none (he is drawn as before and the find is open).

## Capabilities

### New Capabilities
- `stripes-hunt`: the input, event and state, the server route, the buff, and what the viewer shows when he is found.

### Modified Capabilities
<!-- none: uses the existing worker_treat event as it is -->

## Impact

- `packages/sim`: `SimState.stripes`, input `find_stripes`, event `stripes_found`, treat reason `stripes_found`, effect in `EventSystem`, `formatTick`.
- `apps/server`: `POST /api/stripes` (session, same-origin, rate limit), an input for the player's elf.
- `apps/viewer`: click detection on his figure, the request, hiding him once found, the circle and sparkles, the hop, the ticker line.
