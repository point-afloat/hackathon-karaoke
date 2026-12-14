# Proposal

## Why

Players should only be on the market once they have signed in with GitHub. Today anyone who sends a hook event gets an elf, and the sign-in is a small box in the corner of the scene. You want the corner box gone and the whole page to ask for the sign-in first.

## What Changes

- **A sign-in screen.** When sign-in is configured and the viewer has no valid session, the page shows only a sign-in page and nothing of the market. The page is your "Hackathon Karaoke" poster (the cozy desk with the two cats, 16.12.2026) as a full-page picture, with a "Sign in with GitHub" button placed over its lower part. The corner box under the clock is removed. After signing in the market appears, with a small "sign out" in the gear panel.
- **The market needs a session.** With sign-in configured, `GET /api/state`, `GET /api/stream` and `GET /api/players` answer 401 without a valid session. The static page, the assets and the sign-in routes stay open (the page must load to show the screen). `GET /health` and the hook endpoint (token) are unchanged.
- **Elves only for signed-in players.** A hook event for a player creates no elf unless that GitHub login has signed in. The event is still accepted (202) so hooks never fail, but no `worker_join` is queued. A login counts as signed in when the server has seen a valid session of it since it started: at the sign-in callback or on any request that carries its session. Once signed in, the player's elf joins at once and later hook events keep it.
- **Without sign-in configured nothing changes**: local test mode and recordings work as before (no screen, hook events create elves), so the project still runs without GitHub secrets.

## Capabilities

### Modified Capabilities
- `market-server`: the market routes need a session when sign-in is on.
- `hook-events`: a hook event joins a worker only for a signed-in player when sign-in is on.
- `market-hud`: the sign-in screen replaces the corner box.

## Impact

- Code: `apps/server` (`server.ts`, `auth/routes.ts` for the signed-in set), `apps/viewer` (`index.html`, `viewer.ts`, `me.ts`).
- Recording and replay: not affected. Fewer `worker_join` events appear in a day when players have not signed in.
- Security: this is an auth change. The market state becomes private to signed-in players; the existing allow-list of GitHub users (if set) applies as before.

## Out of Scope

- Redrawing or editing the poster: it is used as it is, only scaled down (about 800 px wide) into `apps/viewer/assets/ui/signin.png` by the asset script.
- Roles, per-user views, or hiding parts of the state from some players.
- Persisting the signed-in set across restarts (it is rebuilt from sessions as players reload the page).
- Changing the hook token or how hooks authenticate.
- Making the recording replay (`run.json` file mode) need sign-in.

## Assumptions to confirm

- Only the state, the stream and the players list are protected; the page and assets stay public (they carry no market data).
- A player whose session cookie is still valid after a server restart is counted as signed in at their first request, which is when the page reloads.
- Players with no GitHub login (a hook `--player` that is not a login) never get an elf when sign-in is on.
