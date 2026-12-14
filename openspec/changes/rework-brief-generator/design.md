# Design

## Decisions

**1. The data is a JSON file next to the code, validated at start.** `generator.json` lives in `apps/server/src/briefs/` and is read once with `readFileSync` relative to the module (the Docker image keeps the tree, so it is there). A small hand-written validator (no new dependency) checks the shape and throws one error that names the field; `main.ts` lets it stop the server, since a broken file would otherwise show as bad briefs on the day. Alternative: TypeScript constants as `parts.ts` was. Rejected: the user edits the data as plain JSON.

**2. The draw is separate from the text.** `drawIngredients(random, data)` returns `{ service, item, verb, tech, absurd: [a, b] }`. It re-draws the second absurd constraint while it equals the first, which needs at least two distinct entries (a validation rule). The text of the brief is made afterwards, so a failing LLM never changes what was drawn.

**3. A brief of the new shape** is `{ kind: "problem", service, item, verb, tech, absurd, title, problem, question, constraints }` (`constraints` are the three requirements as written to the player). It is stored as JSON in the existing `brief` column. A row without `kind` is the old shape. The store only parses JSON, so it reads both; the route returns whichever is stored; the viewer branches on `kind`. The hosting rules are not stored: they come from the data file each time the brief is read, so a fix to a rule reaches players who already drew.

**4. One stitch call.** `stitchBrief(config, fetch, ingredients, data)` sends the file's `stitchPrompt` as the system text, with the ingredients as the user text, and expects the JSON object `{title, problem, question, constraints, riddle}`. It reuses `askModel` (so the 8 second timeout and the fixed error messages stay). The checks, in one function `checkStitched(value, ingredients)`:
- `title`: a string of 1 to 6 words;
- `problem`: a string of two or three sentences (split on `.`, `!`, `?`);
- `question`: starts with "How might we" and ends with `?`;
- `constraints`: exactly three non-empty strings;
- `riddle`: at most 20 words, at least 10 characters, and none of the service, item or verb text as a whole word or phrase (case ignored; whole words, because a verb such as "rate" would otherwise reject "celebrate").
Control characters are removed first. Any failed check makes the whole answer unusable; there is no partial use. The constraints are not compared with the drawn ones word for word: the prompt asks the model to restate them, and a model may rephrase. Alternative: show the drawn constraints verbatim and let the model write only the other fields. Rejected for now because the user's prompt says the model restates them; it is a one-line change later if rephrasing causes trouble.

**5. The template fallback has no LLM and no hint data.** The user's file has no hint lines for items, so a riddle "built from the item and verb" without naming them is not possible without more data. The fallback riddle is therefore one of a few generic lines chosen by a stable hash of the ingredients (so a brief always gets the same one). It gives no hint, which is the price of never leaking. The title is `Trouble with {item}` if that is six words or fewer, else the text "A small problem to solve". The problem is the template sentence with the placeholders filled; the question is `How might we {verb} {item} better?`; the constraints are the drawn ones. A later change can add hint lines per item.

**6. The riddle maker wrapper** (`withFallback`) keeps its job: race a timeout, check, and fall back, never throwing. It now wraps the stitch and returns the whole brief text, not only a riddle.

**7. The amendment** keeps its call and list fallback. Its user text is built from the ingredients, the title and the problem (no name, login or id). It may use the words of the brief, since only the owner reads it.

**8. The viewer shows both shapes.** `parseMyBrief` returns a union; `briefLines` gives labelled lines for each: for the new shape Title, Problem, Question, three Constraint lines, and a Hosting rules list; for the old shape the lines it gives today. All text goes in with `textContent`, as now.

## Risks / Trade-offs

- **The model rephrases or adds constraints.** The count check stops extras; a rephrasing cannot be detected. If it matters, switch to verbatim constraints (decision 4).
- **A leaking riddle.** The whole-word check misses a clever allusion that is still too close ("a ride-hailing service" for Uber). The check catches only the literal text, as the old one did.
- **The generic fallback riddle is dull.** Acceptable: it appears only on a Mistral failure.
- **Old briefs next to new ones.** Players who drew before the change keep an old-style brief. Clearing the briefs database before the day gives everyone the new kind.
- **The data file is trusted.** It is checked in with the code; only its shape is validated, not its taste.
