# live-runner Specification

## Purpose
Runs the sim in real time so a market can run for a whole day, take input while it runs, and be asked for its current state, while recorders see every tick as they do in a batch run.

## Requirements

### Requirement: Ticks run on a timer
`runLive` SHALL start from the initial state of the given seed, tell every recorder `onStart` once, and then run one tick after each interval, handing each tick record to the recorders. The interval SHALL default to 1000 ms and be configurable. The first tick SHALL run one interval after the start.

#### Scenario: Interval between ticks
- **WHEN** a run with an interval of 1000 ms is started
- **THEN** after 3500 ms exactly three ticks, numbered 1 to 3, have been recorded

### Requirement: One tick at a time and no catch-up
A tick SHALL NOT start before the previous one has finished. After a tick the next one SHALL be scheduled after the interval minus the time that tick took, and not sooner than immediately. A tick that runs late or takes longer than the interval SHALL NOT cause extra ticks to run to make up the lost time.

#### Scenario: Stalled process
- **WHEN** the timer for tick 4 fires 10 seconds late with an interval of 1 second
- **THEN** exactly one tick runs for it, and tick 5 is scheduled one interval after that tick, with no burst of ticks in between

### Requirement: Inputs for each tick come from a source
The runner SHALL accept an optional input source with the same contract as `runSim`: it is called once at the start of every tick with the number that tick will have, and its result is handed to that tick. If the source throws, that tick SHALL run without inputs, the failure SHALL be reported, and the run SHALL continue.

#### Scenario: Queue feeding a live run
- **WHEN** the source is `() => queue.drain()` and a join input is pushed between tick 2 and tick 3
- **THEN** the join is applied in tick 3 only

#### Scenario: Failing source
- **WHEN** the input source throws during tick 5
- **THEN** tick 5 runs with no inputs, the error is reported, and ticks 6 and later run normally

### Requirement: The current state can be read
The handle returned by `runLive` SHALL give the current state and the current tick number at any time: the initial state and tick 0 before the first tick, and the result of the latest finished tick afterwards.

#### Scenario: Late viewer
- **WHEN** the state is read after tick 7 has finished and before tick 8 has started
- **THEN** it equals the state after tick 7

### Requirement: Stopping ends the run cleanly
`stop()` SHALL prevent any further tick, cancel the pending timer, and tell every recorder `onEnd` exactly once. Calling it again SHALL do nothing. Stopping from inside a recorder during a tick SHALL let that tick finish and then end the run.

#### Scenario: Stop twice
- **WHEN** `stop()` is called twice after 3 ticks
- **THEN** no tick runs afterwards and each recorder received `onEnd` once

### Requirement: Failures do not take the market down
A recorder that throws SHALL be reported through the recorder error handler and skipped for that call, as in `runSim`. If a tick itself throws, the runner SHALL stop, tell the recorders `onEnd`, and report the error.

#### Scenario: Broken recorder
- **WHEN** one recorder throws in every `onTick`
- **THEN** the other recorders still receive every record and the run keeps ticking

### Requirement: A live run matches a batch run
For the same seed and the same inputs per tick, the state after N live ticks SHALL equal the state `runSim` returns for N ticks.

#### Scenario: Equivalence
- **WHEN** a live run and a batch run with the same seed and a join input at tick 3 both run 10 ticks
- **THEN** their final states are equal

### Requirement: A run can start from a given state
`runLive` SHALL accept an optional starting state. When given, the run SHALL begin from that state instead of the initial state of the seed, tell the recorders `onStart` with the given state, and number its first tick one after the state's tick. The seed in the run's metadata SHALL be the state's seed.

#### Scenario: Continuing after tick 5
- **WHEN** a run starts from the state a batch run had after 5 ticks, with the same inputs from then on, and runs 3 ticks
- **THEN** its ticks are numbered 6 to 8 and its state equals that of a batch run of 8 ticks
