# setup-download Specification

## Purpose

How the game hands each player the personalised setup file: automatically once they press "I'm ready", with the link as the fallback.

## Requirements

### Requirement: The setup file downloads when the player presses ready
When a signed-in player presses "I'm ready" and the server accepts the press, the page SHALL start the download of `GET /hook/setup.py` (saved as `souk-setup.py`) from that click. It SHALL do so at most once per browser tab session, so a later press, a reload of the intro or the guide SHALL NOT download it again by itself. Nothing SHALL be downloaded without a click, for a player who is not signed in, or when the server refuses the press.

#### Scenario: The first press
- **WHEN** a signed-in player presses "I'm ready" and the server accepts it
- **THEN** one download of `souk-setup.py` starts

#### Scenario: Pressing or opening again
- **WHEN** the same tab shows the intro again or the player presses the button once more
- **THEN** no second automatic download starts

#### Scenario: A refused press
- **WHEN** the server answers the press with an error
- **THEN** no download starts

### Requirement: The player is told what was saved and what to do
After the download has started, the waiting text of the intro and of the settings box SHALL say that the file `souk-setup.py` was saved, give the command to run it (`python3 souk-setup.py`, with `python` on Windows, in a repository the player commits in, Python 3.14 or newer), say that the file holds the team's token and should be deleted after it has run, and show a visible link to download it again. If the download could not start, the same text SHALL offer the link in its place and SHALL NOT show an error.

#### Scenario: Saved
- **WHEN** the download has started
- **THEN** the waiting text names `souk-setup.py` and the command, and has a link "Download it again"

#### Scenario: Blocked
- **WHEN** the browser blocks the download
- **THEN** the text shows the link and the command, and no error

#### Scenario: The guide
- **WHEN** the player opens the join guide
- **THEN** it still offers the download link, as before

### Requirement: The file stays protected
The route SHALL stay as it is: a session is needed, a cross-site request is refused, the answer is `no-store` with an `attachment` disposition, and the player's requests are rate limited. The page SHALL start the download by a link to the route and SHALL NOT read the file into the page, log it, or keep it.

#### Scenario: No session
- **WHEN** the file is requested without a session
- **THEN** the answer is 401

#### Scenario: Another site
- **WHEN** the file is requested by a request marked cross-site
- **THEN** the answer is 403
