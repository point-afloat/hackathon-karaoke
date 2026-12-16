# hook-client Specification

## Purpose
The small script that turns a player's Claude Code session into an elf in the market: it forwards hook events to the market server without leaking anything else and never gets in Claude's way.

## Requirements

### Requirement: The script sends only the event, the player and a hashed session
In hook mode the script SHALL take its URL, token and player from the environment, else from its config file, and SHALL read the hook's JSON from standard input and post `{ event, player, session }` to `<MARKET_URL>/api/event` with `Authorization: Bearer <MARKET_TOKEN>`. `event` SHALL be the hook event name, or `Commit` when the script was started with the argument `commit` (by the git hook, which gives it no input), and only the ten known names SHALL be sent. `session` SHALL be a SHA-256 hash of the session id, never the id itself; for `Commit` it SHALL be a hash of a fixed word and the player. No other field of the hook input SHALL be sent, and the tool input (command, files, output) and anything about the commit SHALL NOT be read.

#### Scenario: A tool call
- **WHEN** Claude Code runs the hook with a `PostToolUse` input that contains a prompt, a file path and a tool name
- **THEN** the request body has exactly the keys `event`, `player` and `session`, and none of those values appear in it

#### Scenario: One session, one value
- **WHEN** two events of the same session are sent
- **THEN** both carry the same `session` value, which differs from the session id

#### Scenario: A commit
- **WHEN** the script runs with the argument `commit`
- **THEN** the request body has exactly the keys `event` (`Commit`), `player` and `session`, and standard input is not read

#### Scenario: A commit is never held up
- **WHEN** the server refuses the event or cannot be reached
- **THEN** the script exits with status 0 within its timeout

### Requirement: The script never disturbs Claude Code
In hook mode the script SHALL print nothing to standard output or standard error and SHALL exit with code 0 whatever happens: missing or invalid configuration, invalid input, an event it does not know, a refused or failing call, or an unreachable server. Each attempt SHALL give up after 1.5 seconds. Redirects SHALL NOT be followed.

#### Scenario: The server is down
- **WHEN** the server does not answer
- **THEN** the script ends within the timeout, prints nothing and exits 0

#### Scenario: A wrong token
- **WHEN** the server answers 401
- **THEN** the script prints nothing, exits 0 and does not retry

### Requirement: Session start and end are retried when rate limited
`SessionStart` and `SessionEnd` SHALL be retried up to twice when the server answers 429, waiting the `Retry-After` value (at most 2 seconds). Other events SHALL be sent once.

#### Scenario: A busy server
- **WHEN** a `SessionStart` call is answered 429 once and then 202
- **THEN** the script has sent it twice and the second one was accepted

#### Scenario: A tool call is limited
- **WHEN** a `PostToolUse` call is answered 429
- **THEN** it is not repeated

### Requirement: Configuration comes from the environment
The script SHALL read `MARKET_URL` (an http or https URL), `MARKET_TOKEN` and `MARKET_PLAYER`. Without a valid URL or a token it SHALL send nothing. The player name SHALL default to the operating-system user name and SHALL be at most 40 characters.

#### Scenario: Missing token
- **WHEN** `MARKET_TOKEN` is not set
- **THEN** nothing is sent

#### Scenario: A long name
- **WHEN** `MARKET_PLAYER` has more than 40 characters
- **THEN** the name sent is cut to 40

### Requirement: Setup prints the settings to merge
`setup` SHALL print JSON with an `env` block (`MARKET_URL`, `MARKET_TOKEN`, `MARKET_PLAYER`) and a command hook for each of the nine Claude Code events, using the absolute path of the script. `setup` SHALL NOT write any file.

#### Scenario: Setup output
- **WHEN** `setup --url https://market.example --token abc` runs
- **THEN** the output is valid JSON with nine hooks that run the script, and no file is created or changed

### Requirement: Check reports whether the connection works
`check` SHALL take its settings from the environment or from the flags `--url`, `--token` and `--player` (flags win), SHALL send a harmless `Notification` event and print in plain words whether it was accepted, refused for a wrong token, rate limited, or unreachable. It SHALL warn when the URL is http and the host is not local. It SHALL NOT print the token.

#### Scenario: Settings from flags
- **WHEN** `check --url <url> --token <token>` runs with no environment settings
- **THEN** it uses them and reports the outcome

#### Scenario: Wrong token
- **WHEN** the server answers 401
- **THEN** the output says the token was refused, and the token does not appear in it

### Requirement: The package has a run guide
`apps/hook/README.md` SHALL explain installation for players, what is sent and what is not, how to run `check`, and what to do when it fails, and SHALL tell the organizer where the token comes from and that https should be used.

#### Scenario: The guide covers the privacy promise
- **WHEN** a player reads the guide
- **THEN** it states that prompts, tool names, file paths and the session id are not sent

### Requirement: A player joins with one command
`join --url <server> --code <code>` SHALL exchange the code for the team token and the player's name, store them in a config file under `~/.config/souk/` readable only by the player, copy the script next to it, hook the current repository when it is run inside one, and send a test event. The token SHALL NOT be printed. Running `join` again SHALL change nothing that is already right. A bad code SHALL be reported with its reason and change nothing.

#### Scenario: A first join
- **WHEN** a player runs `join` with a valid code inside a repository
- **THEN** the config file exists with mode 0600, that repository has a `post-commit` hook, and a following `git commit` there sends one `Commit` event

#### Scenario: A join outside a repository
- **WHEN** `join` runs in a folder that is not a repository
- **THEN** the config file and the script are saved, no hook is written, and the player is told to run `add-repo` in a repository

#### Scenario: A bad code
- **WHEN** the code is wrong, used or expired
- **THEN** the command prints that it was not accepted and writes nothing

### Requirement: A repository is hooked one at a time
`add-repo [path]` SHALL write an executable `.git/hooks/post-commit` with one line that runs the script with the argument `commit`, in the repository at `path` (the current one when left out). It SHALL NOT overwrite or change an existing `post-commit` hook, change any git setting or write anything outside that repository and the player's `~/.config/souk/` folder: when a hook exists, or the repository sets its own `core.hooksPath`, it SHALL print the line to add and leave everything as it is. Outside a repository it SHALL fail with a clear message.

#### Scenario: A new hook
- **WHEN** `add-repo` runs in a repository with no `post-commit` hook
- **THEN** the file exists, is executable and runs the script with `commit`, and no git setting has changed

#### Scenario: An existing hook
- **WHEN** the repository already has a `post-commit` hook
- **THEN** that file is unchanged and the line to add is printed

#### Scenario: Hooks of its own
- **WHEN** the repository sets its own `core.hooksPath`
- **THEN** nothing is written and the line to add is printed, with a note that the hooks live elsewhere

#### Scenario: Not a repository
- **WHEN** the folder is not a git repository
- **THEN** the command fails with a message and no file is written

### Requirement: A player can leave and check
`leave` SHALL remove the hook files that `join` and `add-repo` wrote (a `post-commit` file only when it is exactly the file written) and delete the folder under `~/.config/souk/`. `doctor` SHALL check the config, each hooked repository, the server and a test event, and say which one fails. Neither SHALL print the token.

#### Scenario: Leaving
- **WHEN** `leave` runs after `join`
- **THEN** the hook files we wrote and the folder are gone, and a `post-commit` file the player had changed is left

#### Scenario: Something is wrong
- **WHEN** the server cannot be reached and one repository's hook was deleted
- **THEN** `doctor` says the server failed and which repository is not hooked, and that the rest is fine

### Requirement: The script can show the rules and install two Claude skills
`rules` SHALL print the text the server serves as `rules.md`, or a clear message when it cannot be fetched. `join` SHALL ask (the question defaults to yes) whether to install two user-level skills, `souk-rules` (explain the rules and answer questions from the printed rules only) and `souk-check` (run `doctor`, explain each failing part and its fix, never show the config file), each limited to running our own command; `--no-skills` SHALL skip the question, and a missing `~/.claude` SHALL be created so that the skills are there whenever the player starts using Claude Code. A skill file SHALL carry a marker, SHALL be replaced only while it still holds the marker, and SHALL be removed by `leave` on the same condition. The skills SHALL NOT contain the rules themselves.

#### Scenario: Installing
- **WHEN** `join` runs and the player answers yes, with or without a `~/.claude` folder
- **THEN** both skill files exist (the folder is created when missing) and each allows only the script's own command

#### Scenario: No skills
- **WHEN** the player answers no, or `--no-skills` is given
- **THEN** no skill is written, no `~/.claude` folder is created, and with `--no-skills` nothing is asked

#### Scenario: An edited skill
- **WHEN** a player has changed a skill file and runs `join` again
- **THEN** the file is left as it is

#### Scenario: The rules
- **WHEN** `rules` runs while the server is reachable
- **THEN** it prints the served text, and prints a clear message when the server is not reachable
