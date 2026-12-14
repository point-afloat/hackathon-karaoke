# Proposal

## Why

An elf's name should be the player's GitHub name, and the HUD should be able to show the friendly name people use (for example "Annika Weber") rather than only the login ("annikaw"). Today the cards show the login for a signed-in player and "Elf 3f9a" for anyone not known yet, and the message ticker names elves only by the short id ("Elf 3f9a gets hot cocoa"), so the story of the day never names a person.

## What Changes

- **The name comes from GitHub.** With sign-in on, a player's name is the GitHub login of the session, and a hook event can neither set nor change it (the first spelling kept today is always the login, because the sign-in is seen before the first event; the plan makes this a rule).
- **A display name for the HUD.** The sign-in also reads the profile's `name` (the one people set on GitHub). It is trimmed, stripped of control characters, cut to 40 characters, and ignored when empty; then the login is the display name. It travels in the signed session cookie and in the players list as `displayName`.
- **The HUD shows the display name.** Player cards and the ticker use `displayName`, else the login, else "Elf <short id>". The ticker's messages about an elf ("Elf 3f9a gets hot cocoa") name the person instead.
- **No new scope.** The profile call already made at sign-in returns the name; the access token is still forgotten afterwards.

## Capabilities

### Modified Capabilities
- `github-sign-in`: the sign-in also reads the profile name and keeps it in the session.
- `market-server`: the players list carries `displayName`, and names come from the sign-in.
- `market-hud`: cards and ticker messages use the display name.

## Impact

- Code: `apps/server` (`auth/github.ts`, `auth/session.ts`, `players.ts`, the players route), `apps/viewer` (`cards.ts`, `narrate.ts`, the players fetch in `viewer.ts`).
- Recording and replay: none. The names list is in memory and was never recorded; nothing is added to `SimState`, the tick record or the day file, so recorded days stay valid. A replayed day shows what the players list gives at that moment, as today (the short id when it knows nobody).
- Privacy: the display name is something the player chose to publish on GitHub; it is shown only to signed-in players (the players list needs a session) and is never sent to the LLM (Mistral) or kept in a file. The login was already shown.

## Out of Scope

- Letting players choose another name inside the market.
- Recording names into the day file so that a replay without the server shows them.
- Names for players who have not signed in (with sign-in off the names stay the hook's player names).
- Showing the GitHub picture address (still never sent).
