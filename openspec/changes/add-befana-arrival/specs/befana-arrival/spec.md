# Spec Delta

## Purpose

La Befana comes to the market when it opens and tells everyone to get their surprises, which is how each player gets their secret brief.

## ADDED Requirements

### Requirement: La Befana arrives when the market opens
In the tick that opens the market, the sim SHALL make one `befana_arrive` event and set `SimState.befana` to `{ id, startTick, endTick }`, where `startTick` is that tick and `endTick` is `startTick` plus about 90 ticks (one constant). The tick that reaches `endTick` SHALL remove `befana` from the state. She SHALL come once per day: an open market, a state without a `market` record, and a state recorded before this change SHALL make no arrival. The event SHALL be recorded with the tick's events.

#### Scenario: The market opens
- **WHEN** a tick gets `open_market` for a closed market
- **THEN** its events contain `befana_arrive` and the next state has `befana` with `endTick` after `startTick`

#### Scenario: She leaves
- **WHEN** the tick reaches `endTick`
- **THEN** `befana` is missing from the state

#### Scenario: Never twice
- **WHEN** the market is already open, or the state has no `market` record
- **THEN** no `befana_arrive` event is made

### Requirement: She walks in, calls and walks out
While `befana` is in the state the scene SHALL draw an extra figure, separate from the visitor crowd and drawn only from the state and the clock. She SHALL walk from the gate to a place in front of the tree that is not inside any stall, the tent or the tree, stand there with a calling pose while the ticker and a speech bubble show her lines, and walk back to the gate at the end. Her place, her pose and her line SHALL be pure functions of the tick and the clock, so a replay at any speed shows the same. Without her own sprites a placeholder figure SHALL be drawn.

#### Scenario: Walking in
- **WHEN** the arrival has run for 5 ticks
- **THEN** she is drawn between the gate and her place, on the way, facing the way she goes

#### Scenario: Calling
- **WHEN** the arrival has run for 40 ticks
- **THEN** she stands at her place with a speech bubble that holds one of her lines

#### Scenario: Not before, not after
- **WHEN** the state has no `befana`
- **THEN** no Befana figure is drawn and no bubble is shown

### Requirement: Each player takes their surprise from her
While `befana` is in the state, a signed-in player who has no brief SHALL get a panel "La Befana has a surprise for you" with a "Take my surprise" button, which can be closed. The button SHALL use the existing `POST /api/brief` and SHALL then show the player's own brief with a Continue button. A player who already has a brief SHALL not get the panel. No part of a brief SHALL be in the state, the stream, the day file or the console because of this.

#### Scenario: Taking it
- **WHEN** she is there, the player has no brief and presses the button
- **THEN** the player's brief is drawn and shown to them only

#### Scenario: Already drawn
- **WHEN** the player already has a brief
- **THEN** the panel does not open

#### Scenario: Missed her
- **WHEN** the player opens the page after she has left and has no brief
- **THEN** the panel does not open and "Draw my secret brief" is still in the brief panel

### Requirement: The order for a new player
For a new signed-in player the viewer SHALL go through: the intro and the ready button, the waiting until the market opens, La Befana's surprise, the elf creator, the join guide. A step SHALL be skipped when it does not apply: the intro when the market is already open or the player is ready, the surprise when the player has a brief or she is not there, the creator when the player has an avatar. With sign-in off none of this opens.

#### Scenario: A new player
- **WHEN** a new player presses "I'm ready" and the market opens
- **THEN** La Befana's panel opens, then after Continue the elf creator, then the join guide

#### Scenario: A returning player
- **WHEN** a player with a brief and an avatar opens the page
- **THEN** none of the steps open by themselves

### Requirement: The fortune teller is her daughter
Texts in the scene and in `docs/design.md` that call La Befana the fortune teller SHALL say that the tent belongs to her daughter. This changes words only.

#### Scenario: The tent
- **WHEN** a player reads the tent's texts
- **THEN** none says that La Befana runs the tent
