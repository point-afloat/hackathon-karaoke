## Why

The briefs now come as a curated pool (`brief-pools.json`, version 7): one-line briefs (a title and a tagline), a list of technical constraints, hosting rules, the prompts for the riddle and for fresh briefs, and the absurd twists for the tombola. The generator of `generator.json` (random verb, item and service, text written by Mistral) did not produce briefs that players understood or enjoyed, so it is replaced.

## What Changes

- `brief-pools.json` replaces `generator.json`; the server loads and checks it at start (a broken file stops the start, naming the field).
- A player's brief is one brief of the pool plus one constraint, drawn from a seeded shuffle of a day seed: nobody gets the same brief or the same constraint as another player while any are left.
- A player may draw another brief and constraint again, up to `BRIEF_REROLLS` times (default 3); the pair they give up goes back to the pool.
- Optional fresh briefs (`FRESH_BRIEFS`, default on, needs Mistral): at the first draw Mistral writes 15 more briefs with `freshPrompt`, given 5 random briefs of the pool as examples. Each is checked; they are stored and added to the pool. If the call fails or nothing passes, the curated pool is used.
- The riddle of a brief is written by Mistral from `riddlePrompt`; a failed or leaking riddle becomes a generic riddle.
- The tombola amendment is an entry of `tombolaTwists` (no model call).
- The server logs only the day seed and the pool version, never brief text.
- The viewer shows the new brief (title, tagline, constraint, hosting rules) and a "Draw another" button; briefs stored in earlier shapes are still shown.

## Capabilities

### New Capabilities
- `brief-pools`: the pool file, its checks at start, the seeded draw without duplicates, re-rolls and fresh briefs.

### Modified Capabilities
- `secret-briefs`: the content of a brief and how it is drawn.
- `mistral-riddles`: Mistral writes the riddle and the fresh briefs; it no longer writes brief text or amendments.
- `tombola`: the amendment comes from `tombolaTwists`.
- `brief-generator-data`: retired (its file and checks are replaced by `brief-pools`).

## Impact

`apps/server/src/briefs/` (pool file and loader, seeded draw, routes, store with a new column and table, Mistral calls), `apps/server/src/tombola/amendments.ts`, `main.ts`, `apps/viewer/src/briefs.ts` and the brief panel, `SIGN_IN.md`. The database `BRIEFS_DB` gets one new column and one new table, added when missing; old rows stay valid.

**Out of scope:** who may draw and when (the Befana hand-out flow is unchanged); the tombola rules; hosting the participants' apps; a collective draw at one moment; calling Claude (Mistral is used); a public sign that someone re-rolled; the sim.

**Replay impact:** none. Nothing is recorded in a tick or frame; briefs stay private to their owner and out of the stream, the snapshot, the day file and the console.
