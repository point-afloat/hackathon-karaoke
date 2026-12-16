## ADDED Requirements

### Requirement: Signed-in players can buy from a stall
`POST /api/purchase` with `{ stallId, itemId }` SHALL require a signed-in player (401 otherwise), a request from the same origin (403 otherwise) and SHALL use the per-player rate limit of the preferences route (429 with a retry hint). The worker SHALL be the one of the player's login. When the purchase is valid against the current state it SHALL push a `buy_item` input and answer 200 with the elf's coins after the price; otherwise it SHALL answer 409 with a plain reason (`closed stall`, `not sold here`, `not enough coins`, `sold out`, `already bought`, `no elf yet`) and push nothing. The player's name SHALL NOT be taken from the request body.

#### Scenario: Bought
- **WHEN** a signed-in player with enough coins posts a purchase for an item on an open stall's shelf
- **THEN** the answer is 200, one input is pushed, and the next frames show the coins and the item

#### Scenario: Refused
- **WHEN** the player has too few coins
- **THEN** the answer is 409 `not enough coins` and no input is pushed

#### Scenario: Not signed in
- **WHEN** the request has no session
- **THEN** the answer is 401

### Requirement: The goods are served
`GET /api/goods` SHALL answer with the catalogue (items and shelves) as JSON. It holds nothing secret.

#### Scenario: Listing
- **WHEN** the page asks for the goods
- **THEN** it gets every item with id, name, price, kind and the shelves
