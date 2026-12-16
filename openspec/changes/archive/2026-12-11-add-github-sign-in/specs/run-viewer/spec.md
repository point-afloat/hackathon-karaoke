# Spec Delta

## ADDED Requirements

### Requirement: The viewer shows who is signed in
When the server offers sign-in, the viewer SHALL show a "Sign in with GitHub" link to `/auth/login` for a visitor without a session, and the signed-in user's avatar and login with a sign-out button otherwise. When the server does not offer sign-in, nothing SHALL be shown.

#### Scenario: Signed out and signed in
- **WHEN** `/api/me` answers 401 and then 200 after signing in
- **THEN** the link is replaced by the avatar, the login and the sign-out button
