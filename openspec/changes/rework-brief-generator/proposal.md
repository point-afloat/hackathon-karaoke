# Proposal

## Why

The current brief (a product, an audience, a twist and a few articles, all handwritten) tells the player what to build. The organizers want open problems instead: a need ("people need to adopt lost mittens"), a famous service as an analogy, and three constraints (one technical, two absurd) that fit one person with AI coding agents in about five hours and one light container. The new generator is described in a data file the user wrote (version 4): lists of services, items, verbs and constraints, the hosting rules every app must follow, a template, and a prompt that turns the drawn ingredients into a problem statement. The server should use it, and the old generator should go.

## What Changes

- **A data file** `apps/server/src/briefs/generator.json` (the version 4 file) holds all of that. The server loads it at start and refuses to start, naming the problem, when it is malformed (a list missing or empty, fewer than two absurd constraints, a template without its placeholders).
- **A new draw:** one service, one item, one verb, one tech constraint and two different absurd constraints, from the same unpredictable random source as today. The old parts (`parts.ts`: products, audiences, twists, articles) and the old draw are removed.
- **A stitched brief:** Mistral turns the ingredients into a title (at most six words), a problem (two or three sentences, never a solution), one "How might we ...?" question, the three constraints, and a riddle (at most 20 words). The answer is checked strictly. When Mistral is off, too slow (8 seconds) or fails a check, a template with no LLM is used: the template sentence with the drawn ingredients, a plain title, the constraints word for word, and a generic riddle that names nothing of the brief.
- **What the owner sees:** title, problem, question, the three constraints and the hosting rules. The riddle stays the only public text (`GET /api/riddles`, the closed stalls); the brief stays private to its owner.
- **The tombola amendment** is asked for with the new shape (ingredients, title and problem; still no name or login) and keeps its list fallback.
- **Old briefs keep working:** a brief already stored in the old shape is read and shown as before (the viewer shows both shapes). New draws use the new shape only.
- Docs: `apps/server/SIGN_IN.md` says where the data file is and what it holds.

## Capabilities

### New Capabilities
- `brief-generator-data`: the contents of the data file and its validation at start.

### Modified Capabilities
- `secret-briefs`: what a brief is made of, how it is drawn, what the owner sees, the riddle, and reading old briefs.
- `mistral-riddles`: the one stitch call, its checks, and the amendment prompt shape (the capability is the home of every Mistral call).

## Impact

- Code: `apps/server/src/briefs/` (new `generator.ts` and `generator.json`, a new `draw.ts`, new `stitch.ts`, and updated `riddleMaker.ts`, `riddle.ts`, `mistral.ts`, `routes.ts`, `store.ts`; `parts.ts` removed), `apps/server/src/tombola/amendments.ts`, `apps/server/src/main.ts` (load and validate the file), `apps/viewer/src/briefs.ts` and the brief panel in `viewer.ts`.
- Data: the `briefs` SQLite table keeps its columns; the `brief` text column holds either shape, told apart by a `kind` field that old rows lack. No migration of existing rows.
- Recording and replay: none. A brief is never in a frame, the tick record or the day file.
- Privacy: unchanged. Only the ingredients and the stitched text go to Mistral, never a name, login or id; the key never appears in any output.

## Out of Scope

- Who can draw and when (the ready, Befana and brief flow is unchanged).
- The tombola's rules, and any other part of the sim.
- Hosting or checking the participants' apps (the hosting rules are only shown).
- Re-drawing briefs for players who already have one.
- Changing the data lists themselves (they are the user's file as given).
