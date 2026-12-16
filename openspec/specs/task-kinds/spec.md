# task-kinds Specification

## Purpose
Tasks come in kinds with a value. Stalls ask for refills in chunks of 10 units, and finished tasks pay coins.

## Requirements

### Requirement: Refills come in chunks of 10 units
A stall SHALL ask for one refill task per 10 missing units: while the units missing from the stall's maximum minus 10 units for each of its open refill tasks is at least 10, and the stall has fewer than 5 open refill tasks, the stall producer SHALL create one more refill task. A finished refill task SHALL add 10 units to its stall, never above the maximum.

#### Scenario: A drained stall asks for several chunks
- **WHEN** a stall with maximum 100 is at 80 units and has no open refill task
- **THEN** 2 refill tasks are created, and no more while they are open

#### Scenario: A chunk adds 10
- **WHEN** a refill task for a stall at 55 units finishes
- **THEN** the stall has 65 units

#### Scenario: The cap
- **WHEN** a stall is empty
- **THEN** it has at most 5 open refill tasks at any time

### Requirement: Tasks have a kind and a value
A task SHALL be one of `refill` (value 1), `polish_stall` (value 3) or `decorate_square` (value 5) or `help_visitor` (value 2, described below), each with a duration in ticks. A finished `polish_stall` SHALL give its stall an attractiveness modifier of 1.3 for 300 ticks. A finished `decorate_square` SHALL add one decoration to the state, up to 10, and each decoration SHALL add 0.02 to the service score, which stays at most 1.

#### Scenario: Polishing
- **WHEN** a polish task for a stall finishes
- **THEN** that stall has an active modifier with factor 1.3 for 300 ticks

#### Scenario: Decorating has a cap
- **WHEN** a decorate task finishes with 10 decorations in the state
- **THEN** there are still 10 decorations

### Requirement: Polish and decorate tasks arise slowly
Each stall without an open polish task SHALL create one with a chance of 0.003 per tick, and the market SHALL create a decorate task with a chance of 0.004 per tick while none is open. The chances SHALL be drawn from the tick's rng. Together with the sales of the stalls (0.02 units per visitor per tick) they are tuned so that four elves get about one task a minute each at a tick a second.

#### Scenario: At most one open
- **WHEN** a decorate task is open
- **THEN** no second decorate task is created

### Requirement: Finished tasks pay coins
A finished task SHALL add its value in coins to the worker that did it, kept on the worker.

#### Scenario: Coins for a decorate task
- **WHEN** the worker of player "ada" finishes a decorate task
- **THEN** that worker has 5 more coins

### Requirement: Tasks cost stamina and elves regenerate it
Every worker SHALL have stamina from 0 to 100, 100 when missing. Each task kind SHALL have an effort: 10 for refill, 25 for polish_stall and 40 for decorate_square and 15 for help_visitor. A worker SHALL take a task only if its stamina is at least the task's effort, and taking it SHALL subtract the effort. A worker without a task SHALL regain 0.5 stamina per tick, twice as much while it has a treat, never above 100; a worker at work SHALL regain none.

#### Scenario: A hard task tires the worker
- **WHEN** a worker with 100 stamina takes a decorate task
- **THEN** it has 60 stamina, and after the task it needs 80 idle ticks to reach 100 again

#### Scenario: Too tired for a task
- **WHEN** an idle worker has 20 stamina and only a polish task (effort 25) is open
- **THEN** it does not take the task, and takes it after 10 more idle ticks

#### Scenario: Light work in between
- **WHEN** a worker has 20 stamina and a refill and a polish task are open
- **THEN** it takes the refill

### Requirement: Petting cats is a private pastime
Petting cats SHALL NOT be a task: the sim SHALL make no task for it, give no coins or stamina for it and keep no state about the cats. `pet_cat` SHALL be a wish, besides the task kinds, that a player may put in the order or the refused list of their preferences; the preferences are valid with it, and the elf follows them as for any kind. Having it in the order does not stop the elf taking tasks.

#### Scenario: No task for cats
- **WHEN** a market runs for a long time, with an elf that has `pet_cat` first
- **THEN** no task of kind `pet_cat` is ever created

#### Scenario: Players can rank it
- **WHEN** a player's preferences name `pet_cat` in the order or in the refused list
- **THEN** the preferences are valid

#### Scenario: Still takes tasks
- **WHEN** an elf with `pet_cat` first is idle and a refill task is open
- **THEN** it takes the refill task

### Requirement: Visitors can need a helping hand
A task of kind `help_visitor` SHALL have value 2, effort 15 and a duration of 15 ticks, and carry a `problem` key from a fixed list of at least 12. Each tick, a help task SHALL be created with a chance of 0.0003 per visitor, while fewer than 4 help tasks are open, with a problem that no open help task has. A finished help task SHALL add 2 visitors, and pays its value in coins like any task.

#### Scenario: More visitors, more problems
- **WHEN** the chance is computed with 60 visitors and with 15 visitors
- **THEN** it is four times as high with 60

#### Scenario: At most four open
- **WHEN** four help tasks are open
- **THEN** no further help task is created

#### Scenario: No same problem twice at once
- **WHEN** a help task is created while others are open
- **THEN** its problem differs from the problems of the open ones

#### Scenario: A happy visitor
- **WHEN** a help task finishes in a market with 20 visitors
- **THEN** the market has 22 visitors, before the slow drift of that tick

#### Scenario: Players can rank it
- **WHEN** a player's preferences name `help_visitor` in the order or in the refused list
- **THEN** the preferences are valid and the elf follows them like for any kind
