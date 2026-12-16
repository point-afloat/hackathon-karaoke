# Tasks

## 1. The tree in the sim

- [x] 1.1 Add `SimState.tree` (`commits` per player and bin, `ornaments`), the inputs `commit { workerId, bin }` and `hang_ornament { workerId }`, the events `tree_light` and `ornament_hang`, the conversion in `inputsToEvents` and their effect in `EventSystem`, with `MAX_ORNAMENTS` as a constant. Verify: `npx vitest run` and `npx tsc --noEmit` in `packages/sim` pass, with tests for counts per player and bin, the order of the players, a bin out of range being ignored, the ornaments' order, the oldest leaving at the cap, and a tick with and without a commit differing only in the tree.

## 2. The server

- [x] 2.1 Add `SubagentStop` and `Commit` to `HOOK_EVENTS` and queue the two inputs in the `/api/event` handler under the sign-in rule, the commit with the bin worked out from the server's clock. Verify: `npx vitest run` in `apps/server` passes, with tests for each event, the bin at 09:00, 09:04, 09:05 and 23:59 in `TREE_TZ`, a player who is not signed in, a wrong token and a 429, none of which reach the queue.
- [x] 2.2 Read, validate and send the tree settings (`TREE_START`, `TREE_END`, `TREE_SLOT_MINUTES`, `TREE_TZ`, `TREE_PLAYERS`) with the clock in the snapshot and the stream, and document them in `apps/server/.env.example`. Verify: `npx vitest run` in `apps/server` passes, with tests for the defaults, a changed end and slot length, and each invalid value stopping the start with a message naming the setting.
- [x] 2.3 Add the join codes and the script route: `POST /api/join-code` (signed-in sessions only), `POST /api/join` (one use, 15 minutes, one answer for every bad code, per-address rate limit) and `GET /hook/market-hook.mjs`, all 404 with sign-in off. Sensitive (it hands out the token): stop after this task. Verify: `npx vitest run` in `apps/server` passes, with tests that a code works once, expires after 15 minutes, is refused without a session, that a wrong, used and expired code give the same answer, that the rate limit answers 429, that a new code replaces the old one, and that no token appears in a log line or in a URL.

- [x] 2.5 Write `rules.md` (the market and its elves, the commit tree with rows, bulbs, stages and the time line, ornaments, what is sent and never read, how to join, hook and leave) from the specs and `docs/design.md`, and serve it at `GET /hook/rules.md` (public, 404 with sign-in off). Verify: `npx vitest run` in `apps/server` passes, with tests that the file is served as text, that the stage thresholds named in it match the constants of the viewer, that it contains no token or address, and that sign-in off gets 404; then the user reads the text and confirms it (it is what the players will be told).

## 3. The hook script

- [x] 3.1 Add `SubagentStop` and `Commit` to the script's event names and the `commit` argument: no stdin read, a session hash from a fixed word and the player, a short timeout and exit status 0 on every outcome. Verify: `npx vitest run` in `apps/hook` passes, with tests that a commit body has exactly `event`, `player` and `session`, that nothing is read from standard input, and that a refused or unreachable server still exits 0.
- [x] 3.2 Add the config file fallback to `readConfig`, the command `join` (exchange the code, save the script and `market.json` with mode 0600, hook the current repository if there is one, send a test event) and `add-repo [path]` (write the `post-commit` hook when absent, never change an existing one or any git setting, print the line to add otherwise, fail clearly outside a repository), and `SubagentStop` in `setup`'s list. Sensitive (a token is stored): stop after this task. Verify: `npx vitest run` in `apps/hook` passes, with tests in a temporary home and repository for a first join, a second join changing nothing, an existing `post-commit` left unchanged with the line printed, a repository with its own `core.hooksPath`, a folder that is not a repository, and a bad code printing its reason; then one real `git commit` in a temporary repository posts one `Commit` to a test server.
- [x] 3.3 Add `leave` (remove the hook files we wrote and the folder) and `doctor`, and the README text. Verify: `npx vitest run` in `apps/hook` passes, with tests that `leave` removes only a hook that is exactly ours and the folder, that `doctor` names each failing part and each unhooked repository, and that neither prints the token.

- [ ] 3.4 Add `rules` (prints the server's `rules.md`), and the two skills written by `join` (`souk-rules`, `souk-check`; asked first, `~/.claude` created when missing, skipped with `--no-skills`; replaced only while they hold our marker) and removed by `leave`. Verify: `npx vitest run` in `apps/hook` passes, with tests in a temporary home that the skills appear only after a yes, not without `~/.claude`, are not replaced once edited, `~/.claude` is created when missing, are removed by `leave`, that each names only its one command, and that `rules` prints the served text or a clear message when the server is unreachable; then one run of `/souk-check` and `/souk-rules` in Claude Code against a test server.

## 4. The pictures

- [x] 4.1 Cut the new bare tree (about 67 logical pixels tall) and the bulb sheet (`bulb_<0-3>_<0-4>`) into the atlas in `assets/build_assets.py`, keeping today's baubles and presents. Verify: `python3 assets/build_assets.py` reports the new sprite count, `npx vitest run` in `apps/viewer` passes with the atlas name list updated, and a screenshot shows the tree and one bulb of each colour and stage.

## 5. The viewer

- [x] 5.1 Read the tree and the settings in `recording.ts`, `view.ts` and `sceneModel.ts`, and add `treeLights.ts` with `treeSlots` and the stage thresholds. Verify: `npx vitest run` and `npx tsc --noEmit` in `apps/viewer` pass, with tests for the grouping at 60 and at 30 minutes, a commit before the start and after the end, a changed end time, the stages at 0, 1, 3, 6 and 10 commits, and a recording without a tree or settings.
- [x] 5.2 Draw the bigger tree, the four wires, the bulbs with their stages and the ornaments in `draw.ts`, with the old formulas as fallback for states without a tree. Verify: `npx vitest run` in `apps/viewer` passes, with tests for stable places, the colour per player, the stage sprite per count, the twinkle depending on the clock only, ornaments as before, and an old state drawn as before.
- [x] 5.3 Re-check what stands near the bigger tree: the choir row, the back stalls, the presents and the walking routes. Verify: `npx vitest run` in `apps/viewer` passes and a screenshot of the plaza and of a choir shows nothing hidden or overlapping.

- [x] 5.4 Show the join command in a box with a copy button on the signed-in viewer page, with a new code on request. Verify: `npx vitest run` and `npx tsc --noEmit` in `apps/viewer` pass, with tests that the box appears only for a signed-in player and not at all when sign-in is off, and a screenshot of the page.

## 6. Check

- [x] 6.1 Sync the specs, run all packages and `openspec validate --specs`, then send a few `Commit` and `Stop` events to a test server and look at the tree in a screenshot, also after restarting with another `TREE_END` and `TREE_SLOT_MINUTES`. Verify: all green and the tree shows the bulbs in their stages, the ornaments, and the re-spaced bulbs after the restart.
