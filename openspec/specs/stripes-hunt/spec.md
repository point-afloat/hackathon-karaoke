# stripes-hunt Specification

## Purpose

The man in the striped hat can be found once per day by a signed-in player, which rewards that player's elf and shows everyone a short effect.

## Requirements

### Requirement: He can be found once a day
A `find_stripes` input with a worker id SHALL make one `stripes_found` event and set `SimState.stripes` to `{ foundBy, tick }` when `stripes` is not set, and SHALL make nothing when it is set. When the worker exists in the state the same tick SHALL also make one `worker_treat` event for that worker with the reason `stripes_found` and a duration of 300 ticks. Two such inputs in one tick SHALL give one find. A state without `stripes` SHALL behave as one where he has not been found.

#### Scenario: The first find
- **WHEN** a `find_stripes` input for an elf in the market arrives and he has not been found
- **THEN** the tick's events contain `stripes_found` and a `worker_treat` for that elf with reason `stripes_found` for 300 ticks, and `stripes.foundBy` is that elf

#### Scenario: Only once
- **WHEN** another `find_stripes` input arrives after the find, or in the same tick
- **THEN** no further event is made and `stripes` does not change

#### Scenario: A finder without an elf
- **WHEN** the worker id is not an elf of the market
- **THEN** the find counts and `stripes_found` is made, and no treat is made

#### Scenario: An old day
- **WHEN** a state recorded before this change, with no `stripes`, is ticked
- **THEN** he can still be found

### Requirement: The server takes the find from a signed-in player
`POST /api/stripes` SHALL need a session, SHALL accept only same-origin requests, SHALL be limited per player like the ready route, and SHALL queue a `find_stripes` input for the player's elf (the worker id of the signed-in login). It SHALL answer 202 without saying whether the find counted. Without a session it SHALL answer 401, for another origin 403, and over the limit 429.

#### Scenario: A signed-in click
- **WHEN** a signed-in player posts from the viewer's page
- **THEN** a `find_stripes` input for their elf is queued and the answer is 202

#### Scenario: Not signed in
- **WHEN** there is no session
- **THEN** the answer is 401 and nothing is queued

#### Scenario: Too often
- **WHEN** one player posts more often than the limit allows
- **THEN** the answer is 429 and nothing more is queued

### Requirement: Everyone sees that he was found
Once `stripes` is set the scene SHALL not draw him as a visitor any more. For about 4 seconds after the find the viewer SHALL show a red circle drawn around his last place, a burst of sparkles and a small hop, then he SHALL walk to the gate and be gone; these SHALL be pure functions of the clock and the recorded find. The ticker SHALL show "<name> found Waldo!" for the `stripes_found` event, with "Someone" when the player is not known.

#### Scenario: He is found
- **WHEN** a frame shows `stripes` for the first time
- **THEN** the circle and the sparkles are drawn at his last place for about 4 seconds, the ticker shows the line with the finder's name, and he is not in the crowd afterwards

#### Scenario: A late viewer
- **WHEN** a viewer opens the page long after the find
- **THEN** he is not drawn and no effect is shown

### Requirement: The click on him
A click on his figure (its box plus a margin of 3 logical pixels) by a signed-in player SHALL post to `/api/stripes` once and show nothing else by itself; a click elsewhere SHALL do nothing for him. With sign-in off a click SHALL do nothing. Stalls, the tent and the Back button SHALL take a click before he does.

#### Scenario: A hit
- **WHEN** a signed-in player clicks his figure
- **THEN** one request is sent to `/api/stripes`

#### Scenario: A miss
- **WHEN** the click is outside the box
- **THEN** no request is sent

#### Scenario: Not signed in
- **WHEN** sign-in is off or the player is signed out
- **THEN** no request is sent
