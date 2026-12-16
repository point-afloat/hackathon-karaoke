## ADDED Requirements

### Requirement: A signed-in player can put what they own on or off
`POST /api/wear` with `{ itemId, on }` SHALL work for signed-in players only, for their own elf whatever the body says, from the same origin, with a JSON content type and the per-player rate limit (401, 403, 415 and 429 as for `POST /api/purchase`). It SHALL answer 409 with a reason (`no elf yet`, `not a cosmetic`, `not bought`) without pushing anything when the sim would refuse, and otherwise push one `set_worn` input and answer 200 with the list the elf will wear.

#### Scenario: Taking a bought scarf off
- **WHEN** a signed-in player whose elf bought a red scarf posts `{ "itemId": "red_scarf", "on": false }`
- **THEN** the answer is 200 and one `set_worn` input is queued for their own elf

#### Scenario: Something not bought
- **WHEN** the player posts an item they have not bought
- **THEN** the answer is 409 `not bought` and nothing is queued
