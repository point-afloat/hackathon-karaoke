# Spec Delta

## ADDED Requirements

### Requirement: The page asks for sign-in first
When sign-in is configured and the viewer has no valid session, the page SHALL show only a sign-in page, the Hackathon Karaoke poster with a "Sign in with GitHub" button over it, and SHALL NOT open the stream or show the market. After sign-in the market SHALL appear with the sign-out button in the gear panel; there SHALL be no sign-in box over the scene. If the server answers 401 while watching, the sign-in screen SHALL come back. When sign-in is not configured the page SHALL show the market as before.

#### Scenario: Signed out
- **WHEN** the page loads without a session and sign-in is on
- **THEN** only the sign-in screen is visible and the stream is not opened

#### Scenario: Signed in
- **WHEN** the page loads with a session
- **THEN** the market is shown and the gear panel has a sign-out button

#### Scenario: Session ends
- **WHEN** the stream answers 401
- **THEN** the sign-in screen is shown again

#### Scenario: Sign-in off
- **WHEN** the server has no sign-in
- **THEN** the market is shown without a sign-in screen
