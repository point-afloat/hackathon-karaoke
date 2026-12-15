# GitHub sign-in: setup

Sign-in is off unless all five settings below are set. Without them `/auth/login` answers 404 and the market works as before.

## 1. Register an OAuth App (once)

GitHub, Settings, Developer settings, OAuth Apps, New OAuth App:

- Homepage URL: the address of the market, e.g. `http://127.0.0.1:8080`
- Authorization callback URL: that address plus `/auth/callback`, e.g. `http://127.0.0.1:8080/auth/callback`

For the hosted market register a second app (or change the URL) with the public https address. Create a client secret and keep it out of git.

## 2. Start the server with these environment variables

| Variable | Meaning |
|---|---|
| `GITHUB_CLIENT_ID` | the OAuth App's client id |
| `GITHUB_CLIENT_SECRET` | the OAuth App's client secret |
| `SESSION_SECRET` | at least 32 random characters, e.g. `openssl rand -hex 32` |
| `ALLOWED_GITHUB_USERS` | the allowed GitHub logins, comma-separated (case does not matter) |
| `PUBLIC_URL` | the address of the market without a trailing slash; https turns on Secure cookies |

The start message says `GitHub sign-in is ON` or lists what is missing (names only, never values).

## 3. Try it once

Open the market page, click "Sign in with GitHub", approve, and you land back on the page with your avatar and login and a "Sign out" button. A GitHub user who is not on the list sees a 403 message.

Notes: sessions last 12 hours and are signed cookies (changing `SESSION_SECRET` signs everyone out). The hook endpoint keeps its bearer token and the stream stays open; nothing but `/api/me` needs a session yet.

## Secret briefs

With sign-in on, each allowed player can press "Draw my secret brief" on the page. The briefs are stored in a SQLite file:

| Variable | Meaning |
|---|---|
| `BRIEFS_DB` | path of the SQLite file (default `out/briefs.db`; directories are created) |

Only the owner can read their brief through the server; the riddles of all drawn briefs are public ("Closed stalls"). Whoever can read the file on the server (the organizer) can read every brief: keep the file out of git and do not share it. Restarting the server keeps the briefs.

### The pool the briefs come from (`src/briefs/brief-pools.json`)

A brief is one brief of this file plus one constraint, drawn when the player takes their surprise from La Befana. The file is checked in with the code and holds: `briefs` (an id, a title and a tagline each), `constraints`, `hostingRules` (shown with the brief), `tombolaTwists` (the tombola's secret amendments), `riddlePrompt` (with `{title}` and `{tagline}`), `freshPrompt` (with `{n}` and `{examples}`), `hintPrompt` (with `{title}` and `{tagline}`) and `hintFallbacks` (at least 5 generic creative nudges of 3 to 40 words). To change anything, edit the file and restart: it is read once at start, and a broken file (a missing field, an empty list, a repeated brief id, a prompt without its placeholders) stops the start with a message that names the field. `BRIEF_POOLS_FILE` names another file to use instead.

**The draw.** The server has a seed for the day. A draw takes the first brief and the first constraint of a seeded shuffle that no other player holds, so nobody gets the same brief or constraint as another player while any are free. The start message shows the seed and the pool version (never brief text); set `BRIEF_SEED` to repeat a draw. A player may draw another brief and constraint with "Draw another" in the brief panel, `BRIEF_REROLLS` times (default 3); the pair they give up goes back to the pool.

**Fresh briefs.** With a Mistral key and unless `FRESH_BRIEFS=0`, the server asks Mistral, as soon as the first player presses "I'm ready" (or at the first draw, if that comes first), for 15 more briefs with `freshPrompt`, giving it 5 random briefs of the pool as examples. Each result is checked (a title of 1 to 10 words, a tagline of 1 to 15 words, not a title already in the pool) and the valid ones are added to the pool and kept in the briefs database. Nobody, the organizer included, sees them before the draw. If the call fails the 25 curated briefs are used.

Briefs already stored keep the shape they were drawn in (older ones are shown as before). To give everyone a brief of the pool, stop the server and delete the file at `BRIEFS_DB`: everyone then draws again (this also removes the stored fresh briefs, so the next first draw writes new ones).

### Hints from the fortune teller

A player can buy a hint, a short creative idea for their own brief, in the fortune teller's tent: click the crystal ball, then "Ask for a hint". A hint costs 4 coins of the player's elf and a player can buy 3 in all (`HINT_PRICE` and `HINT_MAX` in `packages/sim/src/goods/hints.ts`; a re-roll of the brief does not reset the 3). The coins are taken by the sim, so the purchase shows in the day file as a `hint_buy` event of the worker, with no text.

The text is written by Mistral from the title and the tagline of the brief only (never the constraint, the name or the login), and is checked (at most 40 words). Without a key, or when Mistral is slow, fails or gives a bad text, one of the `hintFallbacks` of the pool file is used, so a hint that was paid for is always delivered. It is stored in the briefs database (table `hints`) and shown only to its owner, in the tent and under the brief in the brief panel; it is never in the stream, the snapshot, the day file or the console. Deleting `BRIEFS_DB` also deletes the stored hints, but not the count of hints bought in the day file: after deleting the database in the middle of a day, a player whose count is ahead of the stored hints gets the missing ones the next time they look, without paying again.

## Riddles written by Mistral (optional)

Without a key every brief gets one of five generic riddles. With a Mistral API key set, Mistral writes the riddle of each brief from `riddlePrompt` (and the fresh briefs). The generic riddle is the fallback if Mistral is slow (10 seconds), fails, or gives a riddle that fails a check (more than 20 words, or a word of four letters or more from the brief's title).

| Variable | Meaning |
|---|---|
| `MISTRAL_API_KEY` | a Mistral API key (console.mistral.ai, API keys) |
| `MISTRAL_MODEL` | optional, the model name; default `mistral-small-latest` |

Only the title and the tagline of a brief go to Mistral for a riddle, and example briefs of the pool for fresh briefs: never the constraint, the player's name or login. Mind the plan of your Mistral account: requests on the free Experiment plan may be used by Mistral to train its models. Try it once: set the key, draw a brief, and the start message should say "Riddles are written by Mistral". If the riddle looks generic, Mistral failed (the server console says "using a generic riddle").

## Tombola (organizer button)

With sign-in on, the page shows the tombola. Settings:

| Variable | Meaning |
|---|---|
| `ORGANIZER_GITHUB_USERS` | GitHub logins (comma-separated) who see the "Draw next number" button; they must also be in `ALLOWED_GITHUB_USERS` to sign in. Without any, nobody can draw. |
| `TOMBOLA_DB` | SQLite file for draws, cards and prizes (default `out/tombola.db`, git-ignored) |

Rules: numbers 1 to 90; each signed-in player gets a card of 15 numbers in 3 rows of 5, made the first time they open the page. Tiers: ambo (2 numbers in one row), terno (3), quaterna (4), cinquina (a full row), tombola (the whole card). Each tier is won once, by the card that reached it first (lower GitHub id on a tie). The ambo winner gets a secret amendment (one of the `tombolaTwists` of the pool file), shown only to them; everyone else sees only that a sealed envelope flew to their stall. The other tiers are announced but have no further effect yet. A card made after many draws can win at once. The organizer can read the SQLite files, as with the briefs.

## Running the Docker image

The repository has a `Dockerfile` at its root. Build it where the code is (`docker build -t souk-market .`) or let the host (Sliplane) build it from the repository. No secret is in the image: everything below is set as an environment variable on the host.

- **Port:** the server listens on `8080` on all interfaces. Put https in front of it (the host does) and set `PUBLIC_URL` to that https address.
- **Volume:** mount a volume at `/data`. The day file and the three databases (briefs, elves, tombola) are written there (`DAY_FILE=/data/day.jsonl`, `BRIEFS_DB`, `AVATARS_DB`, `TOMBOLA_DB`). Without a volume a new container starts a new day and loses the briefs and elves. The container runs as the user `node` (not root), so the volume must be writable by it; if the server cannot open `/data/day.jsonl`, fix the volume's owner.
- **After a restart:** set `RESUME=1` to continue the day in `/data/day.jsonl`, and `DAY_START` (an ISO time, the day's real start) so the clock shows the right time.

| Variable | Needed for | Meaning |
|---|---|---|
| `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`, `SESSION_SECRET`, `ALLOWED_GITHUB_USERS`, `PUBLIC_URL` | sign-in | as in section 2 above; without all five, sign-in is off and so are the briefs, the tombola and the setup download |
| `MARKET_PLAYERS` | the opening | how many players must press "I'm ready" (1 to 8, default 4); also the players of the tree |
| `SKIP_INTRO` | tests only | `1` starts a new day with the market already open: no ready button, no La Befana, the first stall opens at once. Not for the real day |
| `MARKET_TOKEN` | the hooks | the team token written into each player's setup file. Set it: when it is not set a new one is generated at every start, and hooks installed before a restart stop working. The start message prints it, so the host's log shows it |
| `ORGANIZER_GITHUB_USERS` | tombola | who sees the "Draw next number" button |
| `MARKET_STALL_THRESHOLDS` | optional | activity that opens each stall, default `5,15,30,50,80` |
| `TREE_START`, `TREE_END`, `TREE_SLOT_MINUTES`, `TREE_TZ`, `CHOIR_EVERY_MINUTES` | optional | the tree's time line and the choir, see `.env.example` |
| `MISTRAL_API_KEY`, `MISTRAL_MODEL` | optional | riddles and fresh briefs written by Mistral |
| `FRESH_BRIEFS`, `BRIEF_REROLLS`, `BRIEF_SEED`, `BRIEF_POOLS_FILE` | optional | fresh briefs on or off (default on), re-rolls per player (default 3), a fixed seed for the draw, another pool file; see "The pool the briefs come from" |

Never set `DEBUG_CONTROLS` on the real day. Each player's setup file (the "Download souk-setup.py" they get when they press "I'm ready") is made by the server from the running market's address, token and the player's login; it needs Python 3.14 or newer on the player's machine.
