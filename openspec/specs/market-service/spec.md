# market-service Specification

## Purpose
How well the market is serving, and how that draws or loses visitors.

## Requirements

### Requirement: The market has a service score
At the end of each tick the sim SHALL compute a service score from 0 to 1 from the new state: 70% the average of the stalls' stock as a fraction of their maximum, and 30% one minus the share of stalls that have a refill task still waiting for an elf (capped at 1). With no stalls the score SHALL be 0.5. The score SHALL be stored in the state.

#### Scenario: Full stalls, nothing waiting
- **WHEN** all stalls are full and no refill task is waiting
- **THEN** the score is 1

#### Scenario: Empty stalls, all waiting
- **WHEN** all stalls are empty and every stall has a refill task nobody has taken
- **THEN** the score is 0

### Requirement: Visitors follow the service
Every 120th tick, after the score is computed, the visitor count SHALL move towards a target of 5 plus 55 times the score (so between 5 and 60) by one visitor; in the other ticks the drift SHALL not move it. The drift SHALL never overshoot the target, and gusts (random events, weather, inputs) SHALL still apply as before, after which the count drifts back, slowly.

#### Scenario: Good service draws a crowd
- **WHEN** the score is 1 and there are 10 visitors
- **THEN** the visitors rise by one every 120 ticks until they reach 60, so about 100 minutes in all

#### Scenario: Poor service thins the crowd
- **WHEN** the score is 0 and there are 40 visitors
- **THEN** the visitors fall by one every 120 ticks until they reach 5, and no further

#### Scenario: A gust settles
- **WHEN** a weather event adds 3 visitors and the service is unchanged
- **THEN** over the next minutes the count drifts back to the target

#### Scenario: No drift between steps
- **WHEN** the tick is not a multiple of 120
- **THEN** the drift does not change the visitor count

### Requirement: The market stays alive
The drift SHALL never take the count below 5 and SHALL never remove visitors from a count that is already below the target.

#### Scenario: Debug removal
- **WHEN** an input removes visitors so that the count is 2
- **THEN** the drift raises it towards the target, not lower
