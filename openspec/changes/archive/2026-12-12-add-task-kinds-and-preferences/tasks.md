# Tasks

## 1. Chunked refills and task kinds (sim)

- [x] 1.1 Make `SimTask.type` a union, add the `TASK_KINDS` table, and produce refills in chunks of 10 with the cap of 5; a finished refill adds 10. Verify: stall and task tests pass, including the three chunk scenarios.
- [x] 1.2 Add polish and decorate tasks, their producers, effects and the decoration bonus. Verify: tests for the modifier, the cap and the "at most one open" rule.

## 2. Players, coins and preferences (sim)

- [x] 2.1 Add `coins`, `stamina` and `preferences` to the worker and credit coins on finished tasks. Verify: coin scenario test; old recorded states still load.
- [x] 2.2 Add the `set_preferences` input and the `preferences_set` event with validation. Verify: valid and invalid input tests; the event is in the tick record.
- [x] 2.3 Replace the assignment with the ranked choice. Verify: the preferred, refused and default scenarios, and the old results when nobody set preferences.

- [x] 2.4 Add stamina: the effort per kind, spending on taking a task, regeneration of idle elves, and the affordability check in the assignment. Verify: the three stamina scenarios; a 3-hour run shows elves resting after hard tasks without the market backing up.
- [x] 2.5 Share the work: idle workers choose in the order fewest coins, then most rested. Verify: tests for both orders and a two-hour run where nobody earns less than a quarter of the best.

## 3. Server

- [x] 3.1 Derive the worker id from the player, join the character on every hook event, ignore `SessionEnd` for release, and update the hook tests and the hook README. Verify: the "player's day" scenario against a real local server.
- [x] 3.2 Add `POST` and `GET /api/preferences` and carry coins, stamina and preferences in the snapshot. Verify: server tests for own-name-only, 401, 400 and the rate limit.

## 4. Check

- [x] 4.1 Run all packages and `openspec validate`. Verify: all green; a 3-hour run keeps the market calm and shows coins growing.
