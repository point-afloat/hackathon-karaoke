# Spec Delta

## Purpose

Tasks come in kinds with a value. Stalls ask for refills in chunks of 10 units, and finished tasks pay coins.

## ADDED Requirements

### Requirement: Refills come in chunks of 10 units
A stall SHALL ask for one refill task per 10 missing units: while the units missing from the stall's maximum minus 10 units for each of its open refill tasks is at least 10, and the stall has fewer than 5 open refill tasks, the stall producer SHALL create one more refill task. A finished refill task SHALL add 10 units to its stall, never above the maximum.

#### Scenario: A drained stall asks for several chunks
- **WHEN** a stall with maximum 100 is at 55 units and has no open refill task
- **THEN** 4 refill tasks are created, and no more while they are open

#### Scenario: A chunk adds 10
- **WHEN** a refill task for a stall at 55 units finishes
- **THEN** the stall has 65 units

#### Scenario: The cap
- **WHEN** a stall is empty
- **THEN** it has at most 5 open refill tasks at any time

### Requirement: Tasks have a kind and a value
A task SHALL be one of `refill` (value 1), `polish_stall` (value 3) or `decorate_square` (value 5), each with a duration in ticks. A finished `polish_stall` SHALL give its stall an attractiveness modifier of 1.3 for 300 ticks. A finished `decorate_square` SHALL add one decoration to the state, up to 10, and each decoration SHALL add 0.02 to the service score, which stays at most 1.

#### Scenario: Polishing
- **WHEN** a polish task for a stall finishes
- **THEN** that stall has an active modifier with factor 1.3 for 300 ticks

#### Scenario: Decorating has a cap
- **WHEN** a decorate task finishes with 10 decorations in the state
- **THEN** there are still 10 decorations

### Requirement: Polish and decorate tasks arise slowly
Each stall without an open polish task SHALL create one with a chance of 0.0005 per tick, and the market SHALL create a decorate task with a chance of 0.0008 per tick while none is open. The chances SHALL be drawn from the tick's rng.

#### Scenario: At most one open
- **WHEN** a decorate task is open
- **THEN** no second decorate task is created

### Requirement: Finished tasks pay coins
A finished task SHALL add its value in coins to the worker that did it, kept on the worker.

#### Scenario: Coins for a decorate task
- **WHEN** the worker of player "ada" finishes a decorate task
- **THEN** that worker has 5 more coins

### Requirement: Tasks cost stamina and elves regenerate it
Every worker SHALL have stamina from 0 to 100, 100 when missing. Each task kind SHALL have an effort: 10 for refill, 25 for polish_stall and 40 for decorate_square. A worker SHALL take a task only if its stamina is at least the task's effort, and taking it SHALL subtract the effort. A worker without a task SHALL regain 0.5 stamina per tick, twice as much while it has a treat, never above 100; a worker at work SHALL regain none.

#### Scenario: A hard task tires the worker
- **WHEN** a worker with 100 stamina takes a decorate task
- **THEN** it has 60 stamina, and after the task it needs 80 idle ticks to reach 100 again

#### Scenario: Too tired for a task
- **WHEN** an idle worker has 20 stamina and only a polish task (effort 25) is open
- **THEN** it does not take the task, and takes it after 10 more idle ticks

#### Scenario: Light work in between
- **WHEN** a worker has 20 stamina and a refill and a polish task are open
- **THEN** it takes the refill
