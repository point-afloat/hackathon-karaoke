# player-preferences Specification

## Purpose
A player steers their character by saying which kinds of task they want first and which they refuse.

## Requirements

### Requirement: A player's character has preferences
A worker SHALL optionally carry preferences: an ordered list of task kinds and a list of refused kinds. A `set_preferences` input naming a worker SHALL replace that worker's preferences, if the kinds are known, no kind is repeated, and no kind is both ordered and refused; otherwise it SHALL change nothing. An invalid input SHALL make no event. A valid input SHALL become one `preferences_set` event in the tick record, applied after the other inputs' events of the same tick are made, so a join in the same tick comes first; for a worker that does not exist the event changes nothing.

#### Scenario: Setting preferences
- **WHEN** the character of "ada" is given an order of decorate_square, then polish_stall, and refuses refill
- **THEN** the worker keeps these and the tick record has one preferences_set event

#### Scenario: Invalid preferences
- **WHEN** a kind is both ordered and refused
- **THEN** the worker does not change and no event is recorded

#### Scenario: Unknown worker
- **WHEN** the input names a worker that is not in the state
- **THEN** no worker changes

### Requirement: An idle worker picks the task it ranks highest
An idle worker that is not leaving SHALL take, among the open tasks it has the stamina for, the one with the best rank in its order; kinds not in the order SHALL rank after the ordered ones, by value, highest first; ties SHALL go to the oldest task. A worker SHALL never take a kind it refuses. A worker without preferences SHALL get the default: by value, highest first. With only refill tasks and no preferences, the assignment SHALL be as before.

#### Scenario: Preferred kind first
- **WHEN** a worker that ranks polish_stall first is idle with an open refill and an open polish task
- **THEN** it takes the polish task

#### Scenario: Refused kind
- **WHEN** a worker refuses refill and only refill tasks are open
- **THEN** it stays idle

#### Scenario: Preferred but too tiring
- **WHEN** a worker ranks decorate_square first but has 30 stamina, with a decorate and a refill task open
- **THEN** it takes the refill

#### Scenario: Default
- **WHEN** a worker without preferences is idle with a refill and a decorate task open
- **THEN** it takes the decorate task

### Requirement: The work is shared between the players
When several workers are idle, they SHALL choose in this order: the one with the fewest coins first, then the most rested, then the order of the workers in the state. Each open task SHALL go to at most one worker.

#### Scenario: The poorest worker goes first
- **WHEN** two idle workers have 9 and 2 coins and one task is open
- **THEN** the worker with 2 coins takes it

#### Scenario: Equal coins
- **WHEN** two idle workers have the same coins and 40 and 90 stamina
- **THEN** the one with 90 takes the task

#### Scenario: A long day
- **WHEN** four workers share a market for two hours
- **THEN** none of them earns less than a quarter of what the best earns

### Requirement: Coins and preferences are in the snapshot
The state snapshot SHALL carry each worker's coins, stamina and preferences. They SHALL NOT include anything secret.

#### Scenario: Snapshot
- **WHEN** a viewer connects
- **THEN** the snapshot lists each worker's coins, stamina and preferences
