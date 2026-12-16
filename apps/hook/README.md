# The market hook

Puts you in Le Souk-Mercatino de Weihnachten. You are one elf for the whole day: it appears once you have **signed in with GitHub** on the market's page, and stays, however many sessions you start and end. One file, no dependencies.

## What is sent, and what is not

Three things leave your machine on every call, and nothing else:

- the **event name** (for example `SessionStart` or `PostToolUse`),
- your **player name**,
- a **hash** of the session id (the market does not use it for anything; the real id is never sent).

A **git commit** sends the same three things (the event is `Commit`): no branch, message, file or repository name is read or sent. Your prompts, the names of tools, file paths, file contents, the transcript and the session id itself are **not** read into the request and **not** sent. The script prints nothing, always exits with 0, gives up after 1.5 seconds and never follows a redirect, so it cannot slow down or break Claude.

## Join with Python (players, the simplest way)

Sign in on the market's page and press "Download souk-setup.py". The file has the market's address, the team token and your GitHub login already written in. Run it in a terminal inside a repository you commit in, from where the browser saved it (for example `python3 ~/Downloads/souk-setup.py`); commits only count in a repository that has the hook, so for another repository run `python3 ~/.config/souk/souk-hook.py add-repo` inside it, or give its folder (`setup /path/to/repo` also works) (Python 3.14 or newer, only the standard library; `python` instead of `python3` on Windows):

```
python3 souk-setup.py
```

It copies itself to `~/.config/souk/souk-hook.py` (readable only by you, because it holds the token), adds a post-commit hook to the repository (never over one that is already there), adds a hook entry for each Claude Code event to `~/.claude/settings.json` (your own entries stay, and a backup `settings.json.souk-backup` is made first; a settings file it cannot read is left alone), and sends a test event. Then delete the downloaded file. Later: `python3 ~/.config/souk/souk-hook.py` inside another repository hooks it too, `... check` sends a test event, `... leave` removes everything it added. The source is `market-setup.py`; the server fills in the three values when a signed-in player downloads it. Only the event name, your player name and a hash of the session id leave your machine. Its tests are `market-setup.test.ts`.

## Join with Node (players, the easy way)

Sign in on the market's page. It shows one command with a one-use code that is good for 15 minutes; copy it into a terminal in one of your repositories:

```
curl -fsSL <market address>/hook/market-hook.mjs | node --input-type=module - join --url <market address> --code K7QX-92MD
```

`join` swaps the code for your settings, saves the script and the settings in `~/.config/souk/` (the settings file is readable only by you), hooks the current repository, sends a test event and tells you in plain words whether it worked. `join` asks whether to install two Claude skills, `/souk-rules` (explains the rules) and `/souk-check` (runs `doctor`); each runs exactly one command of this script. It creates `~/.claude/skills/` when it is missing; answer no, or add `--no-skills`, to skip them. `leave` removes them again (only while they are still ours). It can be run again at any time. It changes no global git setting and writes nothing outside `~/.config/souk/` and the repository's `.git/hooks/post-commit` (it never overwrites a post-commit hook that already exists, and prints the one line to add instead).

| Command | What it does |
|---|---|
| `node ~/.config/souk/market-hook.mjs add-repo [path]` | Hook one more repository (default: the current one). Each repository needs it once. |
| `... doctor` | Names what works and what does not: settings, script, connection, every hooked repository. |
| `... rules` | Prints the market's rules (also what the tree lights mean). |
| `... check` | Sends one test event. |
| `... leave` | Removes the hooks we wrote (only a hook that is exactly ours) and the settings folder. |

Claude Code events (session start, tools, stop ...) are sent by the hooks in `~/.claude/settings.json`, set up with `setup` below. Commits need no Claude Code.

## Install by hand (players)

Only if `join` does not suit you. You need Node 18 or newer (`node --version`) and two things from the organizer: the market's address and the team token.

1. Copy `market-hook.mjs` somewhere permanent, for example `~/market-hook/market-hook.mjs`.
2. Print the settings:
   ```
   node market-hook.mjs setup --url <market address> --token <token> --player <your name>
   ```
   `--player` is optional (your user name is used without it, at most 40 characters). **Use your GitHub login**: your Claude Code events only count for the elf of the GitHub login that has signed in on the market's page, and the case does not matter. A name that is not a signed-in login joins nobody. The command only prints; it writes nothing.
3. Merge the printed `env` and `hooks` keys into `~/.claude/settings.json`. If the file already has `env` or `hooks`, add the entries next to the existing ones instead of replacing them. The token is a shared team token, so do not post this file anywhere.
4. Restart Claude Code.
5. Check the connection:
   ```
   node market-hook.mjs check --url <market address> --token <token>
   ```
   It says in plain words whether the market accepted a test event. Sign in on the market's page first; your elf appears then, and your Claude Code events keep it.

## When it does not work

| `check` says | What to do |
|---|---|
| Not set up: MARKET_URL is not set (or MARKET_TOKEN) | The variables are missing in your shell or in the `env` block of the settings. |
| The market refused the event | The token is wrong, or the address is not the market server. Ask the organizer. |
| The market is rate limiting you | Wait a few seconds. Normal work never reaches the limit (30 calls in a burst, then 10 a second). |
| The market did not answer | Check the address and your network, and ask whether the server is up. |
| Warning: plain http | The token travels unencrypted. Ask for an https address. |

The hook itself never shows errors, on purpose. If your elf does not appear, check that you have signed in on the page with the same GitHub login as `--player`, then run `check`.

## For the organizer

- The token is printed by the server at start (`Hook token: ...`). Set `MARKET_TOKEN` to choose it yourself; one token is used by the whole team, and player names are trusted.
- Serve the market over **https** (Sliplane gives you that). The token is a bearer token and must not travel over plain http.
- The server limits calls per player (burst 30, then 10 a second) and overall (burst 100, then 50 a second). Session start and end are retried by the script when limited.
- There is one elf per player, kept all day: once a player has signed in, every event of theirs (the name is compared without regard to case) makes sure the elf exists, and a session ending releases nobody. When the server restarts, a player counts as signed in again when their page reloads. An elf of a player who stops playing stays idle; the organizer can release it from the test controls.
