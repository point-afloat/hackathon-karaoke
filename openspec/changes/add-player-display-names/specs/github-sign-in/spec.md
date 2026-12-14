# Spec Delta

## MODIFIED Requirements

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
