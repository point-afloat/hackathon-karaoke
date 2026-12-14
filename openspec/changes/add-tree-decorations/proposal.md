# Proposal

## Why

The tree is the heart of the square, but today its lights come from the clock (one per 20 ticks) and its baubles from the lights, so it says nothing about what the team actually does. You want the tree to be the hackathon's time line: it is strung from the foot (the start of the day) to the star (the end), every player has a light in every time slot, and every commit makes that player's light in that slot burn brighter. Finished agent turns still hang an ornament on it. It makes the work visible in the market.

## What Changes

- **Two new hook events.** `Commit` (sent when a player commits) and `SubagentStop` join the known event names, on the server and in the script.
- **Commits come from a git `post-commit` hook, not from Claude.** Nobody has to use an AI tool to light the tree: every commit counts, however it was made, in every repository the player has hooked. The hook calls the script with the argument `commit`, which sends the event name `Commit`, returns at once and always exits 0, so a commit is never slowed down or failed by the market. The script still sends only event, player and a hashed session; it reads nothing of the commit (no message, branch, files or repository name). Nothing global is changed: the hook is added to one repository at a time.
- **One line to join.** The market's repository is not handed out, so a signed-in player copies one line from the viewer and runs it inside a repository they commit in, for example `curl -fsSL https://<server>/hook/market-hook.mjs | node - join --url https://<server> --code K7QX-92MD`. The code works once, for 15 minutes, and the script swaps it for the team token and the player's name; the token itself never appears in the command, the shell history or a screenshot, and the player name is bound to the GitHub sign-in. `join` saves the script and a config file (mode 0600) under `~/.config/souk/`, hooks the current repository, and sends a test event. `add-repo [path]` hooks another repository, `leave` removes everything, `doctor` says what is wrong.
- **A guide for the first sign-in, with a live test.** After the avatar creator, a new player is shown a "Join the market" guide (closable, reachable later from a button) with three steps: (1) copy the join command and run it in a repository you commit in, (2) hook any other repository with `add-repo`, and what to do when a repository has hooks of its own, (3) make a test commit (`git commit --allow-empty -m "market test"`) and watch the page. Each step ticks by itself: the page asks the server what it has seen from this player (code redeemed, hook event received, commit received), so the player knows it works before the day starts, and sees the first bulb of their wire light up. A failing step says what to run next (`doctor`).
- **Claude skills for the players.** For players who use Claude Code, `join` also offers (the question defaults to yes, and `--no-skills` skips it; the `~/.claude` folder is created when it is missing, so the skills are there whenever a player starts using Claude Code) two user-level skills: `/souk-rules`, which explains the rules of the market, the tree and what is sent from a machine, and answers questions about them, and `/souk-check`, which runs `doctor`, reads its result and explains in plain words what to fix. The rules are not copied into the skills: they read them from the server (`node ~/.config/souk/market-hook.mjs rules`, which prints the server's `rules.md`), so the rules are edited in one place and always current. Players who do not use Claude lose nothing: `rules` and `doctor` work in any terminal, and the skills are two small files.
- **Ornaments come from agents finishing.** `Stop` and `SubagentStop` each hang one ornament on the tree, as planned before and with the ornament pictures the tree has today. Every other hook event keeps its present effect (it makes sure the player's elf exists).
- **The tree is a time line.** Four string-light wires wind from the foot to the star, one per player (the first four players to commit, in that order). Each wire carries one bulb per time slot between a start and an end time. A bulb is never dark: with no commit it glows dimly, and with more commits in its slot it goes through the stages lit, bright, big and sparkling. The more commits, the stronger the bulb; the count is unbounded, the number of bulbs is not.
- **The time line is configured.** The server reads `TREE_START` (default `09:00`), `TREE_END` (default `14:00`), `TREE_SLOT_MINUTES` (default `60`; any multiple of 5, for example `30`), `TREE_TZ` (default `Europe/Berlin`) and `TREE_PLAYERS` (default `4`), and sends them to the viewer with the clock. The end of the hackathon is not known yet, so the end and the slot length must be changeable at any time without hurting recorded commits.
- **Commits are recorded as times, not as slots.** The server turns the arrival time into a 5-minute bin of the market's day in `TREE_TZ` and queues `commit { workerId, bin }`. The sim keeps a sparse count per player and bin. The viewer groups the bins into slots with the current settings, so changing the end time or the slot length re-spaces the bulbs and never invalidates a recorded commit. A commit before the start counts in the first slot, one after the end in the last.
- **The tree lives in the sim.** `SimState` gets an optional `tree`: `commits` (per player, per bin) and `ornaments` (who hung them, the newest 24). Two new inputs, `commit { workerId, bin }` and `hang_ornament { workerId }`, become events of the next tick and change it, so the counts are in every frame of the recorded day.
- **The viewer draws what was recorded.** Bulbs from the commit counts and the settings, ornaments as before (their look picked from the player who hung it). A bigger, undecorated tree, drawn at about 67 logical pixels, replaces today's tree and its time-driven lights and baubles. A recording from before this change has no `tree` and keeps the old look.
- **New pictures.** A bare tree and a sheet of bulbs (four colours, five stages) are cut into the sprite atlas by the asset script.
- **Same rules as other events.** The new events pass the token check, the body validation, the global and per-player rate limits and the sign-in rule: without a signed-in player they are accepted and change nothing.

## Capabilities

### Modified Capabilities
- `hook-events`: the two new events and what each one does.
- `hook-client`: the `commit` argument, the `commit` argument, the `install-git-hook` command and the updated name list.
- `sim-input`: the two new inputs and their events.
- `market-scene`: the tree is drawn from the recorded tree: the wires, the bulb stages and the ornaments.
- `market-server`: the tree settings and the bin of a commit; the join codes, the route that serves the script, the join status and the rules text.

### New Capabilities
- `player-onboarding`: the guide shown after the first sign-in, its three steps and their live status.

## Impact

- Code: `packages/sim` (input and event types, `inputsToEvents`, `EventSystem`, `SimState.tree`), `apps/server` (`hookEvents.ts`, the `/api/event` handler, the tree settings next to the clock), `apps/hook` (`market-hook.mjs`, its tests and README), `apps/viewer` (`recording.ts`, `view.ts`, `sceneModel.ts`, `draw.ts`, a new `treeLights.ts`, `assets/build_assets.py` and the sprite atlas).
- Recording and replay: frames hold `SimState`, so `tree` is in every frame and the day replays with the right tree without the sim. The two new events are in the tick record like other input events. Because commits are kept as 5-minute bins and only grouped into slots by the viewer, a changed end time or slot length applies to a recorded day as well. Older recorded days have no `tree` and are shown as before. The JSON-lines day file needs no change. The settings are sent with the clock, so a viewer of a recording needs them from the recording's header; a recording without them uses the defaults.
- Security: a join code is random, single-use, expires after 15 minutes and is only handed to a signed-in player; the exchange route is rate limited and answers every bad code the same way. The token is stored only in the player's config file, never in a URL.
- Privacy: the hook still sends exactly three fields. A new event name `Commit` reveals that the player committed, and the server's own arrival time (rounded to five minutes) decides the bin; nothing more.

## Out of Scope

- Reading git state from repositories, commit messages, per-repository trees, branches or merges, and counting commits that were made before the hook was installed (no backfill).
- Changing global git settings, detecting commits through Claude Code, Windows-specific hook scripts beyond what Node and Git for Windows give, and a way to rotate the team token.
- Other agent events (tool use, prompts, notifications) as ornaments.
- Animations beyond a bulb changing stage and a slow sparkle; lights that depend on the time of day.
- Effects on the sim rules: lights and ornaments do not change service, visitors or tasks.
- Removing or resetting decorations during a day.
- Changing the settings while the server runs (a restart with `RESUME=1` applies them) and a screen to edit them.
- More than `TREE_PLAYERS` wires: commits of further players are counted but not drawn.

## Assumptions to confirm

- The join code is only offered when sign-in is on (it needs a signed-in player to bind the name to); with sign-in off the players set up by hand as before.
- A player hooks every repository they commit in, once (`join` does the first, `add-repo` the others). A commit in a repository that is not hooked, and a fresh clone, is not counted until `add-repo` has run there. No git setting outside the repository is ever changed.
- The stage thresholds (1, 3, 6 and 10 commits in a slot) and the cap of 24 ornaments are first guesses and constants.
- The first four players to commit get the four wires and colours; their order is kept in the state.
- Each `Stop` is one ornament even when a player's turns are short; the per-player rate limit already bounds the flood.
