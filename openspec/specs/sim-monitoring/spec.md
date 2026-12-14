# sim-monitoring Specification

## Purpose

Lets a developer watch a simulation run as readable text, one summary per tick with the changes that happened in it, without influencing the run.

## Requirements

### Requirement: Summary line for every tick
The monitor SHALL print one summary line for every tick of a run. The line SHALL show the tick number, the number of visitors, the current and maximum stock of every stall, the number of tasks and how many of them are assigned, and the number of workers and how many of them are busy.

#### Scenario: Tick summary
- **WHEN** a run of three ticks completes with the monitor registered
- **THEN** exactly three summary lines were printed, for ticks 1, 2 and 3 in that order, each showing the values of the state after that tick

#### Scenario: Busy workers
- **WHEN** a worker is assigned to a task at the end of a tick
- **THEN** that tick's summary line counts that task as assigned and that worker as busy

### Requirement: Changes are listed under the summary line
For every tick the monitor SHALL print one indented line for each change that happened in the tick, directly below that tick's summary line. Changes are: each event applied, a change in the number of visitors, a change in a stall's stock, each task created, assigned or finished, and each worker that joined or left.

#### Scenario: Tick with changes
- **WHEN** in one tick an event changes the visitors, a stall's stock drops, and a task is created
- **THEN** the lines below that tick's summary line name the event, the old and new number of visitors, the old and new stock of that stall, and the created task

#### Scenario: Tick without changes
- **WHEN** a tick has no events, no change in visitors or stock, and no task created, assigned or finished
- **THEN** only the summary line is printed for that tick

#### Scenario: Instant event
- **WHEN** an event without a duration is applied during a tick and has already left the state at the end of it
- **THEN** it is still listed among that tick's changes

#### Scenario: Worker joins and leaves
- **WHEN** a worker joins in one tick and another worker leaves in the same tick
- **THEN** the lines below that tick's summary line include one line naming the worker that joined and one naming the worker that left, and the events that caused them are listed with the worker they name and without a visitor value

### Requirement: Identifiers are shortened
The monitor SHALL show identifiers of stalls, tasks, events and workers shortened to their first 4 characters.

#### Scenario: Shortened id
- **WHEN** a stall with id `076a7bf2-b19f-4197-9fc8-8f9587ff670a` appears in the output
- **THEN** it is shown as `076a`

### Requirement: Output destination is configurable
The monitor SHALL send its lines to a destination chosen when it is created, and to the console when none is given.

#### Scenario: Custom destination
- **WHEN** the monitor is created with a custom destination and a run completes
- **THEN** every line appears at that destination and none on the console

#### Scenario: Default destination
- **WHEN** the monitor is created without a destination
- **THEN** its lines appear on the console

### Requirement: Monitoring does not influence the run
Registering the monitor SHALL NOT change the states of a run and SHALL NOT modify the tick records it receives.

#### Scenario: Same states with and without the monitor
- **WHEN** the same run is executed once without the monitor and once with it
- **THEN** every tick's resulting state is equal in both runs

#### Scenario: Tick record untouched
- **WHEN** the monitor has printed a tick
- **THEN** the tick record it received is equal to a copy taken before it was printed
