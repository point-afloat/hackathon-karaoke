# Spec Delta

## MODIFIED Requirements

### Requirement: Visitors follow the service
Every 120th tick, after the score is computed, the visitor count SHALL move towards a target of 5 plus 55 times the score (so between 5 and 60) by one visitor; in the other ticks the drift SHALL not move it. The drift SHALL never overshoot the target, and gusts (random events, weather, inputs) SHALL still apply as before, after which the count drifts back, slowly.

#### Scenario: Good service draws a crowd, slowly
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
