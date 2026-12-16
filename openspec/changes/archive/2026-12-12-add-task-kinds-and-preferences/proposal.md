# Proposal

## Why

Today the only task is one `refill` that puts a stall back to full, every Claude session becomes its own elf, and every idle elf takes whatever task comes first. That makes the market hectic: elves come and go with the sessions. The design doc wants stalls that spawn varied work, players who steer the market indirectly through priorities, and a currency. This change is the first slice: smaller tasks, several task kinds with different value, coins for the players, and player-wide preferences. Spending the coins and the HUD for the preferences follow in separate changes.

## What Changes

- **Refill in chunks.** A stall asks for one refill task per 10 missing units, not one task for the whole stall. A finished refill adds 10 units. A stall has at most 5 open refill tasks at a time.
- **Task kinds with a value.** Three kinds: `refill` (value 1), `polish_stall` (value 3: the stall gets an attractiveness boost for a while), `decorate_square` (value 5: a lasting bonus to the service score, up to a cap). The stalls create polish tasks and the market creates decorate tasks from time to time, slowly (a few an hour).
- **The players are the workers.** There is one character (still drawn as an elf) per player, for the whole day, instead of one per Claude session. It appears when the player first sends any hook event or sets preferences, and it stays. A session ending no longer releases anything. What the hooks do for the market or for the player beyond that is decided later; for now every hook event only makes sure the player's character exists.
- **Coins.** A finished task pays its value in coins to the character that did it, kept on the character. Spending them is a later change.
- **Preferences per player.** A player's character has one set of preferences: an ordered list of the task kinds they want first, and kinds they refuse. An idle character takes the open task that it ranks highest; refused kinds are never taken; ties go to the oldest task. A player with no preferences gets the default order by value.
- **Stamina.** Every elf has stamina from 0 to 100. Each task kind has an effort (refill 10, polish 25, decorate 40). An elf can take a task only if it has at least that much stamina, and starting the task spends it. Idle elves regenerate stamina slowly, so hard tasks leave an elf resting for a while, while light refills barely tire it. Stamina is shown in the snapshot.
- **Input.** A new input `set_preferences` (worker, order, refused). `worker_join` and the worker id now stand for a player: the id is derived from the player name only.
- **Server.** `POST /api/preferences` for a signed-in player (the HUD will call it) and `GET /api/preferences` for their current values. The state snapshot carries coins and preferences by player; no secrets.

## Capabilities

### New Capabilities
- `task-kinds`: chunked refills, the three kinds, their value and coins.
- `player-preferences`: the preference model, the input and how elves choose.

### Modified Capabilities
- `market-server`: the preference endpoints and the snapshot fields.
- `hook-events`: events join the player's character; a session end releases nobody.

## Impact

- Code: `packages/sim` (task types, `StallTaskProducer`, a new market task producer, `WorkerSystem` assignment, worker fields, inputs), `apps/server` (endpoints, hook events join the player's character, session end ignored), `packages/shared` if the snapshot types live there.
- Recording and replay: frames and the tick record keep their shape; `SimTask` gains a `kind`-specific type value, the worker gains `coins`, `stamina` and `preferences`. A `set_preferences` input appears in the tick record like other inputs. Recorded days from before this change stay valid; the viewer ignores fields it does not know.
- The sim stays pure; chances and numbers are constants.

## Out of Scope

- Spending coins (a stall shop, accessories), and anything on the HUD: the preference screen, coin counter and player cards (their own changes).
- Task art and animations for polishing and decorating (the viewer shows them like a refill for now).
- Showing tired elves in the scene (a sleeping bubble) and changing how stamina regenerates by level.
- What hooks do beyond making sure the character exists (events for the market, help for the player): later.
- Skills per task kind and levels depending on kind (levels still count refills only).

## Assumptions to confirm

- The three kinds and their values (1, 3, 5) and the chunk of 10 units are first guesses and live as constants.
- Stamina: 100 at most, regeneration 0.5 per idle tick (a treat doubles it), efforts 10 / 25 / 40. A tired elf still takes the best task it can afford, rather than resting until it is full.
- One character per player, kept all day; the worker id comes from the player name. Debug elves (test mode) still work as before, with no player.
- Releasing a character (`worker_release`) stays in the sim for the debug panel and the organizer, but no hook sends it.
