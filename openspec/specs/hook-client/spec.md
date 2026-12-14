# hook-client Specification

## Purpose
The small script that turns a player's Claude Code session into an elf in the market: it forwards hook events to the market server without leaking anything else and never gets in Claude's way.

## Requirements

### Requirement: The script sends only the event, the player and a hashed session
In hook mode the script SHALL read the hook's JSON from standard input and post `{ event, player, session }` to `<MARKET_URL>/api/event` with `Authorization: Bearer <MARKET_TOKEN>`. `event` SHALL be the hook event name, and only the eight known names SHALL be sent. `session` SHALL be a SHA-256 hash of the session id, never the id itself. No other field of the hook input SHALL be sent.

#### Scenario: A tool call
- **WHEN** Claude Code runs the hook with a `PostToolUse` input that contains a prompt, a file path and a tool name
- **THEN** the request body has exactly the keys `event`, `player` and `session`, and none of those values appear in it

#### Scenario: One session, one value
- **WHEN** two events of the same session are sent
- **THEN** both carry the same `session` value, which differs from the session id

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
`setup` SHALL print JSON with an `env` block (`MARKET_URL`, `MARKET_TOKEN`, `MARKET_PLAYER`) and a command hook for each of the eight events, using the absolute path of the script, and SHALL NOT write any file.

#### Scenario: Setup output
- **WHEN** `setup --url https://market.example --token abc` runs
- **THEN** the output is valid JSON with eight hooks that all run the script, and no file is created or changed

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
