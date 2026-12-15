# intro-sequence Specification

## Purpose

The order of a day's opening: a closed and empty market, La Befana and the briefs, the market open with every stall closed, the elf creator, and then the first stall.

## Requirements

### Requirement: A closed market has no visitors
While the market is not open, the sim SHALL keep the crowd at zero (the minimum number of visitors SHALL NOT apply), and a new day that waits for its players SHALL start with no visitors. A state without a market record SHALL behave as before.

#### Scenario: Waiting for the players
- **WHEN** a day that waits for its players has run for any number of ticks with the market closed
- **THEN** it has 0 visitors and no stall

#### Scenario: The market opens
- **WHEN** the market opens
- **THEN** the visitors start to arrive again, with the usual minimum

#### Scenario: An old day
- **WHEN** a state has no market record
- **THEN** the visitors follow the old rule

### Requirement: A closed market has no street life
While the market is closed the sim SHALL make no random visitor, weather or choir event, so the ticker says nothing about visitors before the market opens.

#### Scenario: Waiting
- **WHEN** a closed market has run for 400 ticks
- **THEN** none of those events was made

### Requirement: The last ready press calls La Befana
When the number of players who pressed "ready" reaches the players setting, the server SHALL send the sim the input that calls La Befana, once, and SHALL NOT open the market. She SHALL arrive and stay on the plaza until she is sent away.

#### Scenario: Everyone is ready
- **WHEN** the last of four players presses "ready"
- **THEN** a `befana_arrive` event is recorded, the market is still closed, and she stays on the plaza

#### Scenario: She stays
- **WHEN** a long time passes before the market opens
- **THEN** she is still on the plaza and her record has no end tick

### Requirement: A player clicks La Befana to take their brief
Once she hands out the surprises (30 ticks after she arrives, and not before she has walked in), every signed-in player SHALL see a hint under her ("Click La Befana for your surprise!") and a pointer cursor over her figure, and a click on her SHALL open the surprise panel with the existing offer, take and secret brief. This holds also for a player who has a brief from an earlier day: the click shows them that brief again, and it counts as coming to her. No panel SHALL open by itself. The hint SHALL go once the player has taken their surprise, and SHALL NOT be shown over an open panel. With briefs off there is nothing to hand out and no hint.

#### Scenario: A new player
- **WHEN** La Befana is on the plaza and a player without a brief moves over her
- **THEN** the cursor is a pointer, and clicking opens the offer "Take my surprise"

#### Scenario: Not before her calls are done
- **WHEN** she has arrived but has not said her last call ("Sweets for the good, coal for the clever") yet
- **THEN** no hint is shown and clicking her does nothing

#### Scenario: Nothing by itself
- **WHEN** she arrives
- **THEN** no panel opens for anyone until they click her

#### Scenario: A returning player
- **WHEN** a player who has a brief from an earlier day is on the page while she is calling
- **THEN** they see the hint too, and clicking her shows their brief again

### Requirement: The market opens when every ready player has come to La Befana
The server SHALL open the market (the `open_market` input, once) when every player who pressed "ready" has taken their surprise from her and pressed "Continue" in her panel (a `POST /api/brief`, whether or not they already had a brief, then a `POST /api/brief/continue`) and she has been on the plaza at least `BEFANA_MIN_TICKS` (30), or `BRIEF_FALLBACK_TICKS` (50) after she arrived, whichever is first. A player who has not taken theirs by then draws it from the brief panel. The market SHALL then be open with every stall closed, and La Befana SHALL be sent away: her record gets an end tick 8 ticks later (her walk out) and she says goodbye and walks out.

#### Scenario: Everyone has come to her
- **WHEN** the last player takes their surprise and she has been there for her minimum time
- **THEN** a `market_open` event is recorded with no stall opened, visitors arrive, and she leaves within the leave time

#### Scenario: Everyone is quick
- **WHEN** every player has taken their surprise and pressed Continue, a few seconds after tick 30
- **THEN** she stays and calls until her minimum time has passed

#### Scenario: A slow player
- **WHEN** one player never clicks her
- **THEN** the market opens after the fallback anyway

### Requirement: The first stall opens when every ready player has an elf
After the market opened, the server SHALL release the first stall (the `open_first_stall` input, once) when every ready player has an elf and the market has been open at least `ELF_MIN_TICKS` (15), or `ELF_FALLBACK_TICKS` (300) after the market opened, whichever is first. Until then no stall is open, and the activity thresholds SHALL NOT open any. After it, the other stalls open with the team's activity as before.

#### Scenario: Everyone has an elf
- **WHEN** the last player saves their elf in the creator and the minimum time has passed
- **THEN** a `stall_open` event for the first stall is recorded

#### Scenario: Returning players
- **WHEN** every ready player already has an elf from an earlier day
- **THEN** the first stall opens after the minimum time, which they can use to change their elves

#### Scenario: Activity before the first stall
- **WHEN** the team's activity reaches the first threshold while the first stall is not released
- **THEN** no stall opens

#### Scenario: An old recording
- **WHEN** a state has an open market and no `started` field
- **THEN** the stalls are wanted as before

### Requirement: The elf creator opens when the market is open
A signed-in player who was on the page while the market was still closed SHALL get the elf creator (with the name field) when the market opens, not before, also with an elf from an earlier day (the creator shows that elf, so they can change it before the first stall opens), and the join guide SHALL follow it for a player who had no elf. A player who comes later and has an elf SHALL not get it by itself.

#### Scenario: A new player
- **WHEN** the market opens and a player has no elf
- **THEN** the creator opens, and when they close it the join guide opens

#### Scenario: A returning player
- **WHEN** the market opens and a player who has an elf from an earlier day was on the page
- **THEN** the creator opens with their elf, and the first stall opens when the minimum time has passed

#### Scenario: Before the market opens
- **WHEN** a player has no elf and the market is still closed
- **THEN** the creator does not open by itself

### Requirement: The test controls can step through the opening
With the test controls on, "Open the market" SHALL open the market without a stall, "Open first stall" SHALL release the first stall, and "Befana" SHALL call her as before.

#### Scenario: Stepping
- **WHEN** a tester presses "Open the market" and then "Open first stall"
- **THEN** the market is open with no stall after the first press and the first stall opens after the second
