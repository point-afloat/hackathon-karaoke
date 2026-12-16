# worker-lifecycle Specification

## Purpose
Describes how workers enter the market while the day is running and how they leave it, so that a worker which is released finishes the task it has before it goes.

## Requirements

### Requirement: A worker can join
A join input SHALL add a worker with the given id to the state in the tick that receives it. The worker SHALL be able to take tasks from that same tick on.

#### Scenario: New worker joins
- **WHEN** a join input for a worker that is not in the market is applied
- **THEN** the next state contains that worker, and an open task can be assigned to it in that tick

### Requirement: A duplicate join is ignored
A join input for an id that is already in the market SHALL NOT add a second worker and SHALL NOT change the existing worker.

#### Scenario: Same id joins twice
- **WHEN** a join input is applied for a worker that is already in the market
- **THEN** the number of workers is unchanged and the existing worker keeps its tasks

### Requirement: An idle worker leaves when released
A release input for a worker that has no task SHALL remove that worker from the state in the tick that receives it.

#### Scenario: Idle worker released
- **WHEN** a release input is applied for a worker that is not assigned to any task
- **THEN** the next state no longer contains that worker

### Requirement: A busy worker finishes its task before leaving
A release input for a worker that has a task SHALL mark the worker as releasing. A releasing worker SHALL NOT be assigned new tasks, SHALL keep working on its current task, and SHALL be removed in the tick in which that task finishes.

#### Scenario: Busy worker released
- **WHEN** a release input is applied for a worker that is on a task with two ticks left
- **THEN** the worker stays in the state as releasing, the task continues, and the worker is removed in the tick the task finishes

#### Scenario: Releasing worker gets no new work
- **WHEN** a releasing worker is on its task and another task is open
- **THEN** the open task stays unassigned or goes to another worker, and not to the releasing one

#### Scenario: Result of the finished task still applies
- **WHEN** the task of a releasing worker finishes
- **THEN** the effect of the task (for a refill task, the stall is full again) applies in that tick, and the worker leaves in the same tick

### Requirement: A release for an unknown worker is ignored
A release input for an id that is not in the market SHALL NOT change the state and SHALL NOT stop the run.

#### Scenario: Unknown worker released
- **WHEN** a release input is applied for an id that matches no worker
- **THEN** the workers in the state are unchanged and the tick completes normally

### Requirement: Joining and leaving are recorded
Every join and every release SHALL appear as an event in the record of the tick that applied it. A worker that left because of a release SHALL be absent from the state of that tick's record, and a worker that joined SHALL be present.

#### Scenario: Worker leaves
- **WHEN** a releasing worker leaves in tick 6
- **THEN** the state in tick 6's record has no such worker and the state in tick 5's record still has it

### Requirement: A task can be created by an event
Applying a `task_create` event SHALL add a refill task for the named stall, with the refill length the stall task producer uses, so that a worker can pick it up in the same tick. A task for an unknown stall, or for a stall that already has an open refill task, SHALL change nothing.

#### Scenario: Idle worker takes the new task
- **WHEN** a tick gets `task_create` for an existing stall with no open refill task and an idle worker exists
- **THEN** the task is in the tick's created or open tasks and the worker is assigned to it

#### Scenario: Duplicate task
- **WHEN** the stall already has an open refill task and `task_create` arrives for it
- **THEN** no second task is added

### Requirement: An elf can wear things and be sluggish
An elf SHALL be able to carry `wears` (cosmetic ids) and `sluggishUntilTick`. Missing fields SHALL mean nothing worn and not sluggish, so states of older days stay valid. An elf that leaves SHALL take them with it.

#### Scenario: An older state
- **WHEN** a state has elves without these fields
- **THEN** a tick advances it as before, and no elf is sluggish

### Requirement: Coins can be spent
The coins of an elf SHALL go down only by a valid purchase, by exactly its price, and SHALL never become negative. Earning coins SHALL work as before.

#### Scenario: Spend and earn
- **WHEN** an elf with 5 coins buys an item for 3 and then finishes a task worth 2
- **THEN** it has 4 coins

### Requirement: An elf counts its hints
An elf SHALL be able to carry `hints`, the number of hints it has bought, with a missing number meaning 0, so states of older days stay valid. Coins SHALL also be spent by a valid hint purchase, by exactly its price, and never below zero.

#### Scenario: An older state
- **WHEN** a state has elves without `hints`
- **THEN** a tick advances it as before

### Requirement: A new worker starts with coins
When a worker joins the market, the sim SHALL give it 5 coins (`STARTING_COINS`), so that a new player can buy something at once. A join for a worker that is already in the market SHALL change nothing, and workers that joined earlier, or in a recording made before this rule, keep the coins they have.

#### Scenario: A worker joins
- **WHEN** a worker that is not in the market joins
- **THEN** it is added with 5 coins

#### Scenario: A worker joins again
- **WHEN** a worker that is already in the market joins
- **THEN** its coins are unchanged

### Requirement: What an elf wears is a choice among what it owns
An elf owns the cosmetics it has bought (its `bought` counts) and wears some of them (`wears`, missing meaning none). Buying a cosmetic SHALL put it on, and `set_worn` SHALL then put it on or off without touching coins, stock or `bought`.

#### Scenario: Bought and put on
- **WHEN** an elf buys a green hat
- **THEN** it owns the hat and wears it

#### Scenario: Taken off, still owned
- **WHEN** the elf takes the hat off
- **THEN** it still owns the hat (a second purchase is refused as already bought) and wears no hat
