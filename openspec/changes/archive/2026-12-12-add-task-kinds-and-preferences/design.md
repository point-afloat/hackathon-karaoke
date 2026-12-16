# Design

## Decisions

**1. Chunk tasks by units pending.** For a stall, `pending = 10 x open refill tasks`. While `maxStock - stock - pending >= 10` and fewer than 5 refill tasks are open, the producer adds one more. A finished refill adds 10, never above the maximum. `REFILL_TICKS` grows to 10 so a chunk takes a visible while; it is a constant.

**2. Task type is a union.** `SimTask.type` becomes `"refill" | "polish_stall" | "decorate_square"`. `stallId` stays optional (decorate has no stall). One table `TASK_KINDS = { refill: { value: 1, ticks: 10 }, polish_stall: { value: 3, ticks: 20 }, decorate_square: { value: 5, ticks: 40 } }` holds value and duration, so tuning is one place.

**3. Effects of the new kinds.** `polish_stall` adds a modifier like a cozy boost (factor 1.3, 300 ticks) to its stall. `decorate_square` adds 1 to `decorations` in the state, up to 10; the service score gains 0.02 per decoration. Both are small so the slow pace holds.

**4. Producers.** Polish tasks: each stall without an open polish task has a chance of 0.0005 per tick (about 2 an hour per stall). Decorate: chance 0.0008 per tick for the market, at most one open. Both draw from the tick's rng after the existing producers.

**5. The player is the worker.** No new `Players` record: `WorkerElf` gains `coins?: number` (0 when missing), `stamina?` and `preferences?: { order: TaskKind[]; refused: TaskKind[] }`. The worker id is derived from the lower-cased player name only (`workerIdFor(player)`), so one player is one character all day. Coins are credited to the assignee when a task finishes. Debug elves are workers like any other, with default preferences.

**6. Choosing a task.** `assignWork` goes through idle workers in order. For each it takes, among the open tasks it can afford (stamina), the one with the best rank in its own order (kinds not listed rank after the listed ones by value), skipping refused kinds, oldest first on a tie. This replaces "nth idle with nth open task" and gives the same result when nobody set preferences and only refills exist.

**7. Stamina.** `WorkerElf.stamina?` (missing means 100, so old states load). `TASK_KINDS` gains an `effort`: refill 10, polish_stall 25, decorate_square 40. Assigning a task spends its effort; a task is only open to an elf with `stamina >= effort`. Elves that have no task regain `STAMINA_REGEN = 0.5` per tick (doubled under a treat), up to 100; elves at work regain nothing. So an elf that did a decorate task (40) needs about 80 ticks to afford another one, while it can do light refills in between. Stamina is part of the elf in the state, so it is in every frame.

**8. Hooks only make the character exist.** Every valid hook event queues an idempotent `worker_join` for the player (a duplicate join is already ignored), and `SessionEnd` queues nothing. Setting preferences through the server also queues the join, so a player can prepare before their first hook event. What a hook event does beyond that is left open on purpose; the 202 answer and the rate limit stay as they are.

**9. Preferences as an input.** `set_preferences` names the worker (the server derives it from the signed-in player), is validated (known kinds, no duplicates, a kind cannot be both ordered and refused) and becomes one event `preferences_set` in the tick record so a replay can show it. The server accepts it only for the signed-in player's own character.

## Risks / Trade-offs

- A character at 0 stamina with only hard tasks open sits idle; regeneration is slow on purpose, so tune `STAMINA_REGEN` if the market backs up.
- Only four characters work the market, so the pace of the market is the pace of four workers. The task rates and the 10-tick chunk have to suit that; the constants make it easy to adjust.
- Without session end, a character never leaves, and a player who stops playing leaves an idle character. That is calm and harmless; the organizer can release it.
- A player who refuses every kind has an idle character; the HUD should warn (later). The sim allows it.
- More task kinds make a stall pile up refill tasks if nobody works; the cap of 5 keeps the list short.
- Coins are earned but cannot be spent yet. That is deliberate: it keeps the first slice small.
