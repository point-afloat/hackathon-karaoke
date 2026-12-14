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

### The brief generator data (`src/briefs/generator.json`)

A brief is made from this file, which is checked in with the code. It holds: the lists the draw picks from (`services`, `items`, `verbs`, `constraints.tech`, `constraints.absurd`), the `hostingRules` every app must follow (shown to the player with the brief), the `template` sentence (used when Mistral is off or fails) and the `stitchPrompt` that tells Mistral how to write the title, problem, question, three constraints and the riddle. A draw picks one service, item, verb and tech constraint and two different absurd constraints. To change anything, edit the file and restart the server: it is read once at start, and a broken file (a missing field, an empty list, fewer than two different absurd constraints, a template without all six placeholders such as `{service}`) stops the start with a message that names the field. The start message "Briefs: generator data version ..." confirms the file was read.

Briefs already stored keep the shape they were drawn in (older ones are shown as before). To give everyone the new kind of brief, stop the server and delete the file at `BRIEFS_DB`: everyone then draws again.

## Riddles and amendments written by Mistral (optional)

Without a key the riddles come from the handwritten template and the tombola's amendments from a list. With a Mistral API key set, Mistral writes them (the template or list is the fallback if Mistral is slow, fails, or gives a text that fails a check):

| Variable | Meaning |
|---|---|
| `MISTRAL_API_KEY` | a Mistral API key (console.mistral.ai, API keys) |
| `MISTRAL_MODEL` | optional, the model name; default `mistral-small-latest` |

Only the drawn ingredients (service, item, verb and the three constraints) are sent to Mistral for a brief, and the brief's own text for an amendment, never the player's name or login. Mistral writes the whole text of a brief in one call. If its answer fails a check (a title over 6 words, a problem that is not 2 to 3 sentences, a question that does not start with "How might we", not exactly three constraints, a riddle over 20 words or naming the service, item or verb), or it is slow (8 seconds) or fails, the template text is used. Mind the plan of your Mistral account: requests on the free Experiment plan may be used by Mistral to train its models. Try it once: set the key, draw a brief, and the start message should say "Riddles are written by Mistral". If the riddle looks like the template, Mistral failed (the server console says "using the template").

## Tombola (organizer button)

With sign-in on, the page shows the tombola. Settings:

| Variable | Meaning |
|---|---|
| `ORGANIZER_GITHUB_USERS` | GitHub logins (comma-separated) who see the "Draw next number" button; they must also be in `ALLOWED_GITHUB_USERS` to sign in. Without any, nobody can draw. |
| `TOMBOLA_DB` | SQLite file for draws, cards and prizes (default `out/tombola.db`, git-ignored) |

Rules: numbers 1 to 90; each signed-in player gets a card of 15 numbers in 3 rows of 5, made the first time they open the page. Tiers: ambo (2 numbers in one row), terno (3), quaterna (4), cinquina (a full row), tombola (the whole card). Each tier is won once, by the card that reached it first (lower GitHub id on a tie). The ambo winner gets a secret amendment (written by Mistral when configured, else from a list of 12), shown only to them; everyone else sees only that a sealed envelope flew to their stall. The other tiers are announced but have no further effect yet. A card made after many draws can win at once. The organizer can read the SQLite files, as with the briefs.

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
| `MISTRAL_API_KEY`, `MISTRAL_MODEL` | optional | riddles and amendments written by Mistral |

Never set `DEBUG_CONTROLS` on the real day. Each player's setup file (the "Download souk-setup.py" they get when they press "I'm ready") is made by the server from the running market's address, token and the player's login; it needs Python 3.14 or newer on the player's machine.
