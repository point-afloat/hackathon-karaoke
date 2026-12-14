# Proposal

## Why

The secret brief of each player must be seen by that player only. That needs a real identity in the browser. The brief asks for "Sign in with GitHub" (OAuth, basic profile only), restricted to the team's four usernames, instead of magic links. This is also what puts a username and avatar in the manager sidebar later.

## What Changes

- Sign in with GitHub through the OAuth authorization-code flow: `GET /auth/login` sends the browser to GitHub, `GET /auth/callback` takes the code back, asks GitHub who the user is, and starts a session.
- Only GitHub users on an allowlist (`ALLOWED_GITHUB_USERS`, a comma-separated list of logins) can sign in. Anyone else sees a plain refusal and gets no session.
- A session is a signed, expiring cookie (HttpOnly, SameSite=Lax, Secure when the public address is https). No session store, no database.
- `GET /api/me` answers with the signed-in user (GitHub id, login, avatar address) or 401. `POST /auth/logout` ends the session.
- The viewer shows a "Sign in with GitHub" link, or the user's avatar and name with a sign-out button.
- Sign-in is configured with environment variables (`GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`, `SESSION_SECRET`, `ALLOWED_GITHUB_USERS`, `PUBLIC_URL`). Without them, sign-in is off, the routes answer 404, and everything else works as before.

## Capabilities

### New Capabilities
- `github-sign-in`: the login flow, the allowlist and the session.

### Modified Capabilities
- `market-server`: the routes and the configuration.
- `run-viewer`: the sign-in control.

## Impact

- Code: `apps/server` (new `auth/` module with the flow, the session cookie and the allowlist; `server.ts`, `main.ts`); `apps/viewer` (`index.html`, `viewer.ts`, a small `me.ts`).
- No change to the sim, the recording or the replay. Nothing about a user is written to a frame or the day file.
- Secrets: the GitHub client secret and the session secret are read from the environment only, never logged, never sent to the browser, and never written to a file by the code. The GitHub access token is used once to fetch the profile and then dropped.

## Out of Scope

- Requiring sign-in to watch the market or to use the hook endpoint (the hook script keeps its token). Which parts need sign-in is decided when the briefs are added; the briefs are the first thing to require it.
- The GitHub App, push webhooks and commit fetching.
- Roles, an organizer account, several sessions per user, session revocation lists, refresh tokens.
- Registering the OAuth app and choosing the public address: the user does that (see design).
