# sim-input Specification

## Purpose
Lets code outside the simulation, such as a test, a script or later a hook, send input that the simulation applies at a well-defined tick, so that what entered a run can be seen in its recording.

## Requirements

### Requirement: Inputs wait in a queue
The simulation SHALL provide a queue to which outside code can add inputs at any time. Taking the inputs out SHALL return them in the order they were added and SHALL empty the queue.

#### Scenario: Order is kept
- **WHEN** input A, then input B, are added to the queue and the queue is taken out
- **THEN** the result is A followed by B, and a second take returns nothing

#### Scenario: Empty queue
- **WHEN** nothing was added and the queue is taken out
- **THEN** the result is empty

### Requirement: Inputs are handed to the tick as events
Advancing a tick with a list of inputs SHALL turn each input into one event of that tick. Those events SHALL be applied in that tick, after the events from the simulation's own producers, in the order of the inputs, and SHALL appear in that tick's record.

#### Scenario: Input appears in the record
- **WHEN** a tick is advanced with one worker-join input
- **THEN** that tick's record lists one worker-join event, and the event is applied in that tick

#### Scenario: No inputs
- **WHEN** a tick is advanced with no inputs
- **THEN** the tick behaves exactly as it does without the input feature

### Requirement: The runner hands each tick its inputs
When a run is given a source of inputs, the runner SHALL take the inputs available at the start of each tick and hand them to that tick. An input added while a tick is being advanced SHALL be applied in the next tick, never twice and never lost.

#### Scenario: Input added during a run
- **WHEN** an input is added to the queue while tick 3 is being advanced, in a run of five ticks
- **THEN** it is applied in tick 4 and in no other tick

#### Scenario: Run without a source
- **WHEN** a run is started without a source of inputs
- **THEN** it behaves exactly as it does without the input feature

### Requirement: Input does not break recording
A run that receives input SHALL be recorded like any other: every recorder SHALL receive the same records, and the states in the records SHALL be the states the run produced.

#### Scenario: Recorder sees input events
- **WHEN** a run with a worker-join input and a memory recorder completes
- **THEN** the recorded frame of the tick that received the input lists the worker-join event

### Requirement: Inputs can change the visitors and create tasks
`SimInput` SHALL also have `visitor_change` (a whole number of visitors, positive or negative) and `create_task` (a stall id). Each SHALL become one event of the same kind in the tick's events, after the producers' events and in the order of the inputs, with an id drawn from the rng like the other input events. A tick without such inputs SHALL behave as before.

#### Scenario: Visitors arrive by input
- **WHEN** a tick gets the input `visitor_change` with 5
- **THEN** its events contain a `visitor_change` event with delta 5 after the producers' events, and the visitors in the next state are 5 higher than without it (not below zero)

#### Scenario: Task by input
- **WHEN** a tick gets `create_task` for a stall that exists
- **THEN** its events contain a `task_create` event for that stall

### Requirement: An input can add a stall
`SimInput` SHALL also have `add_stall` with an optional starting stock. It SHALL become one `stall_add` event, in input order after the producers' events, with an id drawn from the rng. Applying that event SHALL add a stall to the state with that id, the type "test", the same base attractiveness and maximum stock as the initial stall, and the given stock (the maximum when none is given, never above the maximum or below zero). A tick without such inputs SHALL behave as before.

#### Scenario: Add a full stall
- **WHEN** a tick gets `add_stall` without a stock
- **THEN** the next state has one more stall, with full stock, and the events contain `stall_add`

#### Scenario: A low stall gets its refill task
- **WHEN** a tick gets `add_stall` with stock 5 and an idle worker exists
- **THEN** the new stall gets a refill task in the following tick's task production, and a worker is assigned to it

### Requirement: Inputs can trigger cozy events
`SimInput` SHALL also have `boost_stall` (a stall id), `weather` and `treat_worker` (a worker id). Each SHALL become the matching event, in input order after the producers' events, with its details (reason, factor, kind, delta, duration) drawn from the tick's rng within the ranges of the random events.

#### Scenario: Trigger a boost
- **WHEN** a tick gets `boost_stall` for an existing stall
- **THEN** its events contain a `stall_boost` for that stall and the stall has a modifier in the next state

### Requirement: A purchase is an input
The simulation SHALL accept an input `buy_item` with a worker id, a stall id and an item id, and turn it into one event of the tick only when it is valid under the purchase rules of the `stall-purchases` capability. An invalid one SHALL make no event. The event SHALL be recorded in the tick like other events.

#### Scenario: Recorded
- **WHEN** a tick is advanced with one valid `buy_item` input
- **THEN** its record lists one purchase event and the state shows the coins, stock and effect

#### Scenario: Invalid
- **WHEN** a tick is advanced with a `buy_item` for an unknown item
- **THEN** it makes no event

### Requirement: A hint purchase is an input
The simulation SHALL accept an input `buy_hint` with a worker id and turn it into one `hint_buy` event only when it is valid under the rules of the `fortune-hints` capability; the event SHALL be checked again when applied. An invalid input SHALL make no event.

#### Scenario: Recorded
- **WHEN** a tick is advanced with one valid `buy_hint`
- **THEN** its record lists one `hint_buy` event and the elf has fewer coins and one more hint

### Requirement: Inputs can light the tree and hang ornaments
The input `commit` with a worker id and a bin (the number of the 5-minute part of the market's day, 0 to 287) SHALL become a `tree_light` event that adds one to that worker's count for that bin in the tree. The input `hang_ornament` with a worker id SHALL become an `ornament_hang` event that adds an ornament naming that worker to the tree, keeping only the newest 24. Both SHALL be applied in the tick they are handed to, appear in its record, and be visible in `SimState.tree` (`commits`, `ornaments`) from that tick on. A `commit` with a bin outside 0 to 287 SHALL change nothing. The order of the keys of `commits` SHALL be the order in which workers first committed. The tree SHALL NOT change service, visitors, tasks or workers. A state without `tree` SHALL count as no commits and no ornaments.

#### Scenario: Commits are counted per worker and bin
- **WHEN** worker A commits twice in bin 108 and once in bin 109, and worker B once in bin 108
- **THEN** the tree's commits hold A: {108: 2, 109: 1} and B: {108: 1}, and the record holds four `tree_light` events

#### Scenario: Players keep their order
- **WHEN** worker B commits before worker A
- **THEN** B comes first in the tree's commits

#### Scenario: A bin out of range
- **WHEN** a `commit` arrives with the bin 288 or -1
- **THEN** the tree is unchanged

#### Scenario: Ornaments know who hung them
- **WHEN** `hang_ornament` is handed in for worker A and then for worker B
- **THEN** the tree's ornaments are A then B

#### Scenario: The oldest ornament leaves first
- **WHEN** a 25th ornament is hung
- **THEN** the tree holds 24 ornaments and the first one is gone

#### Scenario: Nothing else changes
- **WHEN** a tick with a `commit` and a tick without are compared
- **THEN** visitors, stalls, tasks and workers are the same apart from the tree

### Requirement: Inputs can put an owned cosmetic on or off
The sim SHALL accept an input `set_worn { workerId, itemId, on }` that becomes the public event `worn_set`. The event SHALL be made only when the elf exists, the good is a cosmetic and the elf has bought it, and the sim SHALL check this again when it applies the event. Applying it with `on` true SHALL add the good to what the elf wears unless it is already there, and with `on` false SHALL remove it. Nothing else changes.

#### Scenario: Taking a scarf off and putting it on
- **WHEN** an elf that bought a red scarf gets `set_worn` off and then on
- **THEN** it wears no scarf after the first and the scarf again after the second

#### Scenario: Not bought
- **WHEN** `set_worn` names a cosmetic the elf has not bought, a good that is not a cosmetic, or an elf that does not exist
- **THEN** no event is made and nothing changes
