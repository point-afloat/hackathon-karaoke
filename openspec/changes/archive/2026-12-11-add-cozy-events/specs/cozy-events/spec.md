# Spec Delta

## Purpose

Small kind, funny things that happen at random in the market, and what they change.

## ADDED Requirements

### Requirement: Cozy events are only kind
Every cozy event SHALL be kind: a stall boost multiplies attractiveness by a factor above 1, weather brings visitors and never removes them, and a treat speeds an elf up. No cozy event SHALL remove stock, remove visitors, remove or slow a worker, or cancel a task.

#### Scenario: Ranges
- **WHEN** events are produced over many ticks and from every input
- **THEN** every boost factor is above 1, every weather delta is positive, every treat has a positive duration, and no event of these kinds has a negative effect

### Requirement: A stall can become popular for a while
A `stall_boost` event SHALL name a stall, a reason, a factor above 1 and a duration in ticks. Applying it SHALL add a modifier to that stall with the factor that is active for that many ticks, counting the tick in which the event happens. An unknown stall SHALL change nothing. A stall's effective attractiveness SHALL be its base attractiveness times the factors of its active modifiers, and a stall's share of the visitors SHALL be its effective attractiveness over the sum of all stalls', so shares add up to 1. Modifiers that are no longer active SHALL be removed from the state.

#### Scenario: Boosted stall sells more, the others less
- **WHEN** one of two equal stalls has an active modifier with factor 2 and there are 12 visitors
- **THEN** it sells 8 and the other 4, 12 in all, as without the boost

#### Scenario: Modifier ends
- **WHEN** a boost with duration 5 has been active for 5 ticks
- **THEN** its modifier is gone from the state and the stalls sell as before

### Requirement: Cozy weather brings visitors
A `weather` event SHALL have a kind (soft snow, starry sky or gingerbread breeze) and a positive visitor delta. Applying it SHALL add that many visitors.

#### Scenario: A flurry
- **WHEN** a weather event with delta 5 is applied to a market with 10 visitors
- **THEN** the market has 15 visitors

### Requirement: A treat makes an elf faster
A `worker_treat` event SHALL name a worker, a reason (hot cocoa, gingerbread or a knitted scarf) and a duration. Applying it SHALL mark the worker as treated for that many ticks, counting the tick of the event. While treated, the progress of the worker's task SHALL count double each tick, so a refill takes about half as long. An unknown worker SHALL change nothing.

#### Scenario: Faster refill
- **WHEN** a treated elf has a refill task with 4 ticks left
- **THEN** after one tick the task has 2 ticks left, and after one more tick it is finished

### Requirement: Cozy events happen at random and are reproducible
For each tick, producers SHALL draw from the tick's rng, after the visitor producer, whether each kind of event happens (about 4% for a boost, 1.5% for weather, 3% for a treat) and its details, so that the same seed and tick give the same events. A boost SHALL pick a stall and a treat a worker that is not leaving; with no such stall or worker, nothing happens.

#### Scenario: Same seed
- **WHEN** the same seed is run twice for 500 ticks
- **THEN** the same cozy events happen in both

#### Scenario: Nothing to boost
- **WHEN** the market has no stalls
- **THEN** no boost is produced
