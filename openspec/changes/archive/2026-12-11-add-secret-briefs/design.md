# Design

## Context

Sign-in gives a session with the GitHub id (archived change `add-github-sign-in`). The server has no database yet. Node 26 ships `node:sqlite`, verified to work with tsx, vitest and tsc here, so no install is needed. See proposal.md for scope.

## Decisions

**1. Parts are data, drawing is a pure function of a random source.** `parts.ts` holds the lists; `drawBrief(random)` takes `random: () => number` in [0,1) and returns a brief, so tests inject a sequence. Production passes a function built on `crypto.randomInt`. Articles are picked without repeats (partial shuffle), count 2 or 3.

**2. Secrecy by construction.** The brief lives only in the SQLite file and in answers to its owner. The sim, the recorders, the stream and the console never receive it. Brief answers carry `cache-control: no-store`. A test greps the stream, snapshot, riddles and console for every part text.

**3. One brief per GitHub id.** Primary key is the id. Saving is `INSERT OR IGNORE`, then reading the row back, so two simultaneous draws leave one row and both callers get it. The draw route draws, tries to save and returns whatever the table holds.

**4. Riddle from hints, with a fixed template.** Each product and twist has a `hint` (a cryptic phrase that never contains the part's words). `riddleFor(brief)` fills `"Behind these shutters: {productHint}, {twistHint}."` style templates (a few variants chosen from the brief by a stable hash, so the same brief always gives the same riddle). Test: no part text occurs inside its riddle, for every combination of parts. This `riddleFor` is the seam where the Bedrock change plugs in, with this template as the fallback.

**5. Storage as a small interface.** `BriefStore { get(id), save(brief), riddles() }` with a SQLite implementation (`node:sqlite`, `DatabaseSync`, prepared statements, WAL not needed). Tests use `:memory:` and a temp file for the restart case. The brief is stored as JSON text in one column; the riddle in another so the public list never reads the brief.

**6. Routes sit next to the sign-in routes.** `createBriefRoutes({ store, sessionOf, random })`, wired in `server.ts` only when `auth` is on. POST checks `Origin` like logout. Errors are fixed strings.

**7. Viewer: a panel, not yet on the stall.** Drawing the riddle on the closed stall in the canvas needs the stalls to know their owners; that is left for a later change. The panel is built with DOM calls and `textContent` only.

## Risks / Trade-offs

- **The organizer can read the SQLite file.** → Accepted: the organizer also builds an app and the brief says everyone is equal; noted for the user.
- **Handwritten parts are limited.** → Lists are easy to extend; Bedrock comes next.
