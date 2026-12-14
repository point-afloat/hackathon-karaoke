# Design

## Decisions

**1. Read the name where the login is read.** `GitHubUser` gains `displayName?: string`, taken from the profile's `name` with `cleanDisplayName`: trim, remove control characters, collapse spaces, cut to 40 characters, drop when empty or not a string. The session cookie carries it (`name`), so a signed-in request knows it without another call; an old cookie without it is still valid and shows the login.

**2. The registry.** `PlayerRegistry.record(player, displayName?)` keeps the first spelling as the name, and the display name of the sign-in; a later call with another display name replaces it (a player who changed their GitHub name gets it on their next sign-in). Events never pass a display name, so they cannot change one. `list()` returns `{ id, name, displayName? }`; the display name is left out when it equals nothing useful (missing).

**3. The viewer.** `PlayerInfo` gains `displayName?`; `cardsOf` shows `displayName ?? name ?? "Elf <short id>"`. `narrate` takes a function that turns a worker id into the shown name, so the ticker says "Annika gets hot cocoa and zooms about." and keeps "Elf 3f9a" for a worker nobody has named. Everything is a pure function of the state and the players list.

## Risks / Trade-offs

- **Long or odd names.** A name is cut to 40 characters and stripped of control characters; the viewer sets text with `textContent`, never as HTML.
- **Two people with the same display name.** The cards show the display name only; the login is still in the players list (and could be shown in a tooltip later).
- **Replays.** A replay without the server has no names, as today.
