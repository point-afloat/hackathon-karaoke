# cozy-events Specification

## Purpose
Small kind, funny things that happen at random in the market, and what they change.

## Requirements

### Requirement: Cozy events are only kind
Every cozy event SHALL be kind: a stall boost multiplies attractiveness by a factor above 1, weather brings visitors and never removes them, and a treat speeds an elf up. No cozy event SHALL remove stock, remove visitors, remove or slow a worker, or cancel a task.

#### Scenario: Ranges
- **WHEN** events are produced over many ticks and from every input
- **THEN** every boost factor is above 1, every weather delta is positive, every treat has a positive duration, and no event of these kinds has a negative effect

### Requirement: A stall can become popular for a while
A `stall_boost` event SHALL name a stall, a reason, a factor above 1 and a duration in ticks. Applying it SHALL add a modifier to that stall with the factor that is active for that many ticks, counting the tick in which the event happens. An unknown stall SHALL change nothing. A stall's effective attractiveness SHALL be its base attractiveness times the factors of its active modifiers, and a stall's share of the visitors SHALL be its effective attractiveness over the sum of all stalls', so shares add up to 1. A stall SHALL sell 0.01 stock per visitor of its share in a tick, so stock goes down slowly and is not a whole number. Modifiers that are no longer active SHALL be removed from the state.

#### Scenario: Boosted stall sells more, the others less
- **WHEN** one of two equal stalls has an active modifier with factor 2 and there are 12 visitors
- **THEN** it sells 0.08 and the other 0.04, 0.12 in all, as without the boost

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
For each tick, producers SHALL draw from the tick's rng, after the visitor producer, whether each kind of event happens (about 0.4% for a boost, 0.1% for weather, 0.3% for a treat) and its details, so that the same seed and tick give the same events. Weather SHALL bring 1 to 3 visitors. A boost SHALL pick a stall and a treat a worker that is not leaving; with no such stall or worker, nothing happens.

#### Scenario: Same seed
- **WHEN** the same seed is run twice for 500 ticks
- **THEN** the same cozy events happen in both

#### Scenario: Nothing to boost
- **WHEN** the market has no stalls
- **THEN** no boost is produced


### Requirement: A choir sings by the tree
A choir SHALL be produced with a chance of about 0.3% per tick (every five and a half minutes or so), and a random stall boost SHALL never carry the reason `choir_nearby`, which belongs to a choir that is singing. A `choir` event SHALL have a duration in ticks between 35 and 50 and a positive visitor delta between 3 and 6. Applying it SHALL add that many visitors once and set `SimState.choir` to `{ id, startTick, endTick }`, where `startTick` is the tick of the event and `endTick` is `startTick` plus the duration. `SimState.choir` SHALL be removed from the state in the tick whose number reaches `endTick`. While a choir is running, a new `choir` event SHALL change nothing, and the producer SHALL NOT make one. The producer SHALL draw whether a choir happens with a chance of about 0.05% a tick, after the other cozy producers, and with it make up to two `stall_boost` events for different stalls chosen at random, with the reason `choir_nearby`, a factor between 1.3 and 1.8 and a duration equal to the choir's, so the boosts end with it. With no stalls, only the visitors are added. A state with no `choir` field SHALL be valid and mean that no choir is running.

#### Scenario: A choir starts
- **WHEN** a `choir` event with duration 40 and delta 4 is applied in tick 100 to a market with 10 visitors
- **THEN** the market has 14 visitors and `choir` is `{ id, startTick: 100, endTick: 140 }`

#### Scenario: A choir ends
- **WHEN** the tick reaches 170
- **THEN** `choir` is missing from the state and the visitors are not changed by it

#### Scenario: One at a time
- **WHEN** a second `choir` event is applied while one is running
- **THEN** the state, the visitors and `choir` are unchanged, and the producer makes none while `choir` is set

#### Scenario: Two stalls get a boost
- **WHEN** the producer makes a choir in a market with five stalls
- **THEN** it also makes two `stall_boost` events for two different stalls, both with the reason `choir_nearby`, a factor above 1 and the same duration as the choir

#### Scenario: Kind effects only
- **WHEN** choirs are produced over many ticks
- **THEN** every delta is positive, every boost factor is above 1, and no choir removes visitors, stock or work

#### Scenario: Old state
- **WHEN** a state recorded before this change, with no `choir`, is ticked
- **THEN** it behaves as a market with no choir
