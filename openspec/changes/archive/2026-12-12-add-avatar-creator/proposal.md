# Proposal

## Why

Every player is one elf for the whole day, and the elves look alike by chance. You want players to make their own elf on their first login, with items they can colour, so that the four characters in the market are recognisable as "mine" and "Annika's".

## What Changes

- **An elf creator.** On their first sign-in a player opens a creator panel and picks: a **look** (one of the 4 elves you made), and a **colour for each of three items**: the hat, the scarf (the collar) and the coat. Each item has the same 8 cozy colours: red, green, blue, purple, pink, gold, teal and cream. A live preview shows the elf as it will look in the market. They can change it again later.
- **Recolouring.** The recolouring happens in the viewer, from masks: the build script writes a mask picture next to the elf sprites that says, for each pixel, hat, scarf, coat or nothing (skin, hair, belt, boots, bag and staff stay as they are). The viewer shifts the hue of the masked pixels to the chosen colour and keeps their light and shadow, so the shading of your art survives. The result is cached per combination.
- **Saving.** The server stores one avatar per GitHub login (`look` and three colour numbers) in a small database like the briefs and the tombola, with `GET` and `POST /api/avatar` for the signed-in player. Everyone sees everyone's avatar: it is part of the players list.
- **In the market.** An elf is drawn with its player's avatar (the old rule by id stays for elves without a player, such as the debug ones). Levels: the elf keeps its look, and the level is shown by a small badge over the head (silver at level 2, gold at level 3).
- **No GitHub picture any more.** Wherever the GitHub user picture was shown (the player cards and the account row in the gear panel), the head of the player's elf is shown instead; a player without an avatar yet gets the default elf's head. The players list stops carrying the GitHub picture address and carries the avatar instead.
- **First login.** After signing in, a player without an avatar sees the creator; they may close it and come back, and until they save, their elf uses the default look.

## Capabilities

### New Capabilities
- `player-avatars`: the avatar data, the recolouring, the routes and the creator.

### Modified Capabilities
- `market-server`: avatars in the players list.

## Impact

- Code: `apps/viewer/assets` (masks), `apps/viewer/src` (recolouring, drawing, creator panel), `apps/server` (store, routes). The sim does not change: the avatar belongs to the login, and the elf is found by the same worker id.
- Recordings and replay: a recorded day does not hold avatars. Replays use the default looks, as for names.
- Depends on `add-market-hud` (the panel component, the players list and the cards). It should be applied after it.

## Out of Scope

- Hair, skin and face choices, other items (bags, lanterns, glasses), other body types, uploads or drawing.
- Per-item shapes (different hats); only colours.
- An avatar for a player who never signs in.

## Assumptions to confirm

- The three items and the 8 colours. The belt, bag, boots and hair keep their own colours.
- The crowned level 3 elf (look 3 today) loses its special look: any look can reach level 3, and the badge shows it.
- Where the masks are tuned by hand and a region looks wrong, I will say so and adjust it; the 4 looks are few enough for that.
