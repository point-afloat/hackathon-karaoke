# elf-levels Specification

## Purpose
Elves grow with the work they do: three levels earned by finished refills.

## Requirements

### Requirement: Elves count their finished refills
Each time a refill task finishes, the elf that was working on it SHALL have its count of finished refills raised by one. A new elf SHALL start at level 1 with no refills counted.

#### Scenario: A refill finishes
- **WHEN** an elf's refill task finishes in a tick
- **THEN** in the next state that elf's count is one higher

### Requirement: The level follows the count
An elf's level SHALL be 1 below 8 finished refills, 2 from 8 refills and 3 from 25 refills, and SHALL never go down or above 3.

#### Scenario: Thresholds
- **WHEN** an elf has 7, 8, 24, 25 and 400 finished refills
- **THEN** its levels are 1, 2, 2, 3 and 3

### Requirement: A level-up is an event
When an elf's level rises in a tick, the events of that tick SHALL include a `worker_level_up` event naming the elf and its new level. It SHALL appear in the recorded frame and SHALL NOT stay in the state.

#### Scenario: Reaching level 2
- **WHEN** an elf's eighth refill finishes
- **THEN** that tick's events include `worker_level_up` for it with level 2, and the elf's level in the state is 2

#### Scenario: No level-up within a level
- **WHEN** an elf's ninth refill finishes
- **THEN** there is no level-up event

### Requirement: Levels change nothing in the market
An elf's level SHALL NOT change which tasks it takes, how fast it works, or any other rule.

#### Scenario: Same work at any level
- **WHEN** a level 3 elf and a level 1 elf are given the same task
- **THEN** it takes both the same number of ticks
