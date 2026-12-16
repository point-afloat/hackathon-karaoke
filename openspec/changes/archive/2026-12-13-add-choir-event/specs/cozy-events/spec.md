# Spec Delta

## ADDED Requirements

### Requirement: A choir sings by the tree
A `choir` event SHALL have a duration in ticks between 35 and 50 and a positive visitor delta between 3 and 6. Applying it SHALL add that many visitors once and set `SimState.choir` to `{ id, startTick, endTick }`, where `startTick` is the tick of the event and `endTick` is `startTick` plus the duration. `SimState.choir` SHALL be removed from the state in the tick whose number reaches `endTick`. While a choir is running, a new `choir` event SHALL change nothing, and the producer SHALL NOT make one. The producer SHALL draw whether a choir happens with a chance of about 0.05% a tick, after the other cozy producers, and with it make up to two `stall_boost` events for different stalls chosen at random, with the reason `choir_nearby`, a factor between 1.3 and 1.8 and a duration equal to the choir's, so the boosts end with it. With no stalls, only the visitors are added. A state with no `choir` field SHALL be valid and mean that no choir is running.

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
