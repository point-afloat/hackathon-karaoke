# Design

## Context

The server is a plain `node:http` server with no cookies, sessions or user concept. Node 26 has `fetch` and `node:crypto` built in, and nothing can be installed here, so the flow is written by hand against GitHub's documented OAuth web flow. See proposal.md for scope.

## Goals / Non-Goals

**Goals:** a correct, small, testable sign-in; secrets handled carefully; works without GitHub in tests.
**Non-goals:** see proposal.md.

## Decisions

**1. A separate module, an injected `fetch`.** `apps/server/src/auth/` holds `config.ts` (read and check the settings), `session.ts` (sign and verify cookies), `github.ts` (the three calls to GitHub, taking a `fetch` function) and `routes.ts` (the four handlers). The server only wires them in. Tests pass a fake `fetch` that plays GitHub, so nothing talks to the network and no real credentials are needed.

**2. Authorization code flow with `state`.** `/auth/login` makes a 128-bit random `state` (hex), stores it in a cookie `market_oauth_state` (HttpOnly, SameSite=Lax, Path=/auth, 10 minutes) and redirects to `https://github.com/login/oauth/authorize?client_id=…&redirect_uri=…&state=…` (no `scope`: the public profile is enough). The callback compares the `state` query value with the cookie in constant time, deletes the cookie, then POSTs `client_id`, `client_secret`, `code` and `redirect_uri` to `https://github.com/login/oauth/access_token` with `Accept: application/json`, then GETs `https://api.github.com/user` with the token. A response without a numeric `id` and a `login` is an error. The token is a local variable and is dropped when the handler ends.

**3. Identity is the GitHub numeric id; the allowlist is by login.** The brief restricts access to four usernames, so the allowlist holds logins (compared lowercase). The session carries the id as the stable identity for later features, since a login can be renamed. A renamed user whose new login is not on the list is refused, which is the safe direction.

**4. Stateless signed session cookie.** The value is `base64url(JSON payload) + "." + base64url(HMAC-SHA256(secret, payload part))`. The payload is `{ id, login, avatar, exp }` with `exp` in seconds. Verification recomputes the HMAC, compares in constant time, parses, checks the shape and the expiry. 12 hours covers the hackathon day. No server state means a restart does not sign anyone out; the cost is that a session cannot be revoked before it expires (accepted: four trusted users, one day; changing `SESSION_SECRET` signs everyone out).

**5. Avatar address is checked.** The stored avatar is used only when it is an https address on `avatars.githubusercontent.com`, otherwise it is left out; the viewer puts it in an `<img>` and must not be handed an arbitrary address.

**6. Cookie flags and CSRF.** HttpOnly and SameSite=Lax; Secure when `PUBLIC_URL` is https. `POST /auth/logout` only clears the caller's own cookie, so cross-site logout is a nuisance, not a risk; it still requires the same `Origin`/`Host` check as the debug endpoint when an `Origin` is sent. The login and callback are GET requests by the OAuth design and are protected by `state`.

**7. Configuration is all-or-nothing.** `loadAuthConfig(env)` returns `{ enabled: false, missing: [names] }` unless all five are set and the session secret is at least 32 characters. The start message names missing settings, never values. `PUBLIC_URL` has no trailing slash, and the redirect address is `PUBLIC_URL + "/auth/callback"`.

**8. No secrets in output.** Error responses are fixed strings; the logger gets only the kind of failure ("token exchange failed with status 401"), never a body that could echo the code or the secret. A test greps every response and log line of a failing run for the secret values.

**9. What the user must do, once.** Register an OAuth App on GitHub (Settings, Developer settings): homepage `http://127.0.0.1:8080`, callback `http://127.0.0.1:8080/auth/callback` for local tests, and later a second app (or an additional callback) for the hosted address. Then export the five variables when starting the server. I do not read `.env` files, so the values must come from the shell environment.

## Risks / Trade-offs

- **Cannot be tried against real GitHub from here.** → Everything runs against a fake GitHub in tests; the user runs it once with their own OAuth app, and the guide lists exactly what to expect.
- **Stateless sessions cannot be revoked.** → Accepted, see 4.
- **A hand-written OAuth flow is security code.** → Small, follows the documented flow, covered by negative tests (forged state, tampered cookie, expired cookie, stranger, secret leakage), and every task stops for review.
