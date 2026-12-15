# Design

## Decisions

**1. One pool file, hand-checked.** `apps/server/src/briefs/brief-pools.json` is read once at start (relative to the module, like `generator.json` was). A hand-written check (no new dependency; the Docker build needs the lockfile unchanged) requires: an integer `version`; `hostingRules`, `constraints` and `tombolaTwists` as non-empty lists of non-blank texts; `briefs` as a non-empty list of `{id, title, tagline}` with unique non-blank ids and a title and tagline of text; `riddlePrompt` containing `{title}` and `{tagline}`; `freshPrompt` containing `{n}` and `{examples}`. One error naming the field stops the start.

**2. The draw is seeded and has no duplicates.** The server has a day seed (`BRIEF_SEED` if set, else random at start); it is logged with the pool version, nothing else about briefs is. A draw takes a seeded shuffle of the pool (seed = hash of day seed, player id and roll number) and picks the first brief no other player holds, and the same for constraints (a second shuffle). The pick and the insert happen in one synchronous step, so two simultaneous draws cannot take the same one. If every brief is held (more players than briefs), the shuffle's first entry is used. The roll number is stored.

**3. Re-rolls.** `POST /api/brief/reroll` gives the player a new pair from what is not held by others, excluding the pair they hold now, which goes back. It counts in the row (`rerolls`) and is refused with 409 after `BRIEF_REROLLS` (default 3). The riddle is written again.

**4. Brief shape.** `{kind: "pool", id, title, tagline, constraint}` in the existing `brief` column; the answer adds `hostingRules` from the file and `rerollsLeft`. Rows of the earlier shapes (`kind: "problem"`, and parts without `kind`) are read as stored and shown by the viewer as before.

**5. Fresh briefs.** At the first draw, when `FRESH_BRIEFS` is not off and Mistral is configured and none are stored, one Mistral call with `freshPrompt` (`{n}` = 15, `{examples}` = 5 random briefs of the pool as `title: tagline` lines) is awaited (8 s limit). Each result is checked (title 1 to 10 words, tagline 1 to 15 words, no control characters, not equal to an existing title); the valid ones get an id and are stored in a table `fresh_briefs` and added to the pool. A failure stores nothing and leaves the curated pool; the next draw may try again but not within 60 seconds. They are kept across restarts.

**6. The riddle.** One Mistral call with `riddlePrompt` (`{title}`, `{tagline}` filled) returns `{riddle}`: at most 20 words, at least 10 characters, and no word of 4 letters or more of the title (whole word, any case). A failed call or check gives a generic riddle (the lines of the template fallback). The riddle is written after the draw is stored, so a slow Mistral never holds a seat in the draw; the stored riddle is replaced when it arrives. The answer to the player does not wait for it (it holds the generic riddle); the fresh briefs are asked for when the first player presses "I'm ready", so the first draw rarely waits (10 s at most if it does, with a moving sign on the page).

**7. Amendments** come from `tombolaTwists` with the existing random source; the Mistral amendment call and its prompts are removed.

**8. Privacy.** Brief text is never logged: the only brief related log lines are the seed and pool version at start and the kind of failure of a call. The request to Mistral for a riddle holds the brief's title and tagline only, no player detail. The `/api/riddles` list is unchanged.

## Risks / Trade-offs

- **Fresh briefs are unseen by the organizer:** by design; the checks are only about shape, not taste. `FRESH_BRIEFS=0` turns them off.
- **Fewer briefs than players** repeats briefs; the pool has 25 and the day at most 8 players.
- **A strict riddle check** may reject many riddles; the generic riddle then shows.
