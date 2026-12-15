## ADDED Requirements

### Requirement: Signed-in players can buy a hint
`POST /api/hint` SHALL require a signed-in player (401), a request from the same origin (403), a JSON content type (415) and the per-player rate limit (429), and SHALL allow one request at a time per player (409 `busy`). It SHALL refuse with 409 and a reason (`no brief yet`, `no elf yet`, `not enough coins`, `no hints left`) and deliver nothing when the rules fail. Otherwise it SHALL push `buy_hint`, wait up to 3 seconds for the elf's counter to rise, write and store the hint, and answer 200 with its text. The player SHALL be the signed-in one, whatever the body says. `GET /api/hint` SHALL answer the owner with their hints for the brief held and how many are left, and SHALL deliver a paid hint that was not yet stored.

#### Scenario: Bought
- **WHEN** a signed-in player with a brief and 4 coins posts to the hint route
- **THEN** the answer is 200 with a hint text, and the elf has 4 fewer coins

#### Scenario: No brief
- **WHEN** a player without a brief posts
- **THEN** the answer is 409 `no brief yet` and no coins are taken

#### Scenario: Not signed in
- **WHEN** the request has no session
- **THEN** the answer is 401
