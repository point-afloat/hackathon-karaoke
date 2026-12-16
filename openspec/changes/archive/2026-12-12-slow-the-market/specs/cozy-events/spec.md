# Spec Delta

## MODIFIED Requirements

### Requirement: A stall can become popular for a while
A `stall_boost` event SHALL name a stall, a reason, a factor above 1 and a duration in ticks. Applying it SHALL add a modifier to that stall with the factor that is active for that many ticks, counting the tick in which the event happens. An unknown stall SHALL change nothing. A stall's effective attractiveness SHALL be its base attractiveness times the factors of its active modifiers, and a stall's share of the visitors SHALL be its effective attractiveness over the sum of all stalls', so shares add up to 1. A stall SHALL sell 0.01 stock per visitor of its share in a tick, so stock goes down slowly and is not a whole number. Modifiers that are no longer active SHALL be removed from the state.

#### Scenario: Boosted stall sells more, the others less
- **WHEN** one of two equal stalls has an active modifier with factor 2 and there are 12 visitors
- **THEN** it sells 0.08 and the other 0.04, 0.12 in all, as without the boost

#### Scenario: Modifier ends
- **WHEN** a boost with duration 5 has been active for 5 ticks
- **THEN** its modifier is gone from the state and the stalls sell as before

### Requirement: Cozy events happen at random and are reproducible
For each tick, producers SHALL draw from the tick's rng, after the visitor producer, whether each kind of event happens (about 0.4% for a boost, 0.1% for weather, 0.3% for a treat) and its details, so that the same seed and tick give the same events. Weather SHALL bring 1 to 3 visitors. A boost SHALL pick a stall and a treat a worker that is not leaving; with no such stall or worker, nothing happens.

#### Scenario: Same seed
- **WHEN** the same seed is run twice for 500 ticks
- **THEN** the same cozy events happen in both

#### Scenario: Nothing to boost
- **WHEN** the market has no stalls
- **THEN** no boost is produced
