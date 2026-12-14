# Spec Delta

## ADDED Requirements

### Requirement: A run can start from a given state
`runLive` SHALL accept an optional starting state. When given, the run SHALL begin from that state instead of the initial state of the seed, tell the recorders `onStart` with the given state, and number its first tick one after the state's tick. The seed in the run's metadata SHALL be the state's seed.

#### Scenario: Continuing after tick 5
- **WHEN** a run starts from the state a batch run had after 5 ticks, with the same inputs from then on, and runs 3 ticks
- **THEN** its ticks are numbered 6 to 8 and its state equals that of a batch run of 8 ticks
