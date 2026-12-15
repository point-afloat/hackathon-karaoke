# github-sign-in Specification

## Purpose
Lets the four team members prove who they are, through GitHub, so that later features can show each of them only their own things.

## Requirements

### Requirement: Sign-in uses the GitHub authorization-code flow
When sign-in is configured, `GET /auth/login` SHALL redirect the browser to GitHub's authorization address with the client id, the redirect address `<PUBLIC_URL>/auth/callback`, no scope beyond the basic profile, and a fresh random `state` that is also set in a short-lived HttpOnly cookie. `GET /auth/callback` SHALL accept a code only when its `state` matches that cookie, SHALL exchange the code for an access token with GitHub, SHALL read the user's id, login, avatar address and profile name from GitHub, and SHALL then forget the access token. The profile name SHALL be trimmed, stripped of control characters, cut to 40 characters and ignored when empty, and SHALL be kept in the session as the player's display name; a session made before it existed SHALL stay valid.

#### Scenario: Start
- **WHEN** a browser opens `/auth/login`
- **THEN** it is redirected to GitHub with a state value and holds the same value in a cookie

#### Scenario: Forged callback
- **WHEN** the callback arrives with a state that does not match the cookie, or with no cookie
- **THEN** no code is exchanged, no session is started, and the answer is 400

#### Scenario: A profile name
- **WHEN** GitHub's profile has the name "  Annika Weber " and the login "annikaw"
- **THEN** the session's display name is "Annika Weber" and its login is "annikaw"

#### Scenario: No profile name
- **WHEN** the profile has no name, an empty one or one of only control characters
- **THEN** the session has no display name and the login is used wherever a name is shown

#### Scenario: A long name
- **WHEN** the profile name has 60 characters
- **THEN** the display name has 40

### Requirement: Only allowed users can sign in
Only users whose GitHub login is on the allowlist (compared without regard to case) SHALL get a session. Any other user SHALL be refused with 403 and a plain message, and SHALL get no session cookie.

#### Scenario: A stranger
- **WHEN** GitHub confirms a user who is not on the allowlist
- **THEN** the answer is 403 and no session cookie is set

#### Scenario: Case
- **WHEN** the allowlist holds "Florian-Dev" and GitHub says "florian-dev"
- **THEN** the user is allowed

### Requirement: A session is a signed, expiring cookie
A successful sign-in SHALL set a cookie holding the user's id, login, avatar address and an expiry, signed with `SESSION_SECRET` so that it cannot be changed or made up. The cookie SHALL be HttpOnly and SameSite=Lax, and Secure when `PUBLIC_URL` is https. A session SHALL end after 12 hours. A cookie with a bad signature, a bad shape or an expiry in the past SHALL count as no session.

#### Scenario: Tampered cookie
- **WHEN** a request carries a session cookie with one changed character
- **THEN** `/api/me` answers 401

#### Scenario: Expired
- **WHEN** a request carries a correctly signed cookie whose expiry has passed
- **THEN** `/api/me` answers 401

### Requirement: The session can be read and ended
`GET /api/me` SHALL answer with the signed-in user's id, login and avatar address, or 401 without a valid session. `POST /auth/logout` SHALL clear the cookie. After a successful sign-in the browser SHALL be sent back to the market page.

#### Scenario: Me
- **WHEN** a signed-in browser asks `/api/me`
- **THEN** it gets its own login and avatar, and nothing else about the session

### Requirement: Sign-in is off unless fully configured
Sign-in SHALL be available only when the client id, client secret, session secret, allowlist and public address are all set, and the session secret is at least 32 characters. Otherwise the sign-in routes SHALL answer 404 and the server SHALL say at start that sign-in is off, naming what is missing but never any value.

#### Scenario: Not configured
- **WHEN** the server starts without a client secret
- **THEN** `/auth/login` answers 404 and the start message names the missing setting

### Requirement: Secrets stay secret
The client secret, the session secret, GitHub's access token and the authorization code SHALL NOT appear in any response, log line, error message, redirect address or cookie value.

#### Scenario: A failed exchange
- **WHEN** GitHub refuses the code
- **THEN** the answer is a plain error with no part of the code, token or secret, and the console shows no secret either
