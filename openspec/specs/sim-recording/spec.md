# sim-recording Specification

## Purpose

Describes what the simulation reports about each tick and how recorders receive it, so that what is stored about a finished day can change later without changing the simulation itself.

## Requirements

### Requirement: Each tick produces a tick record
Advancing the simulation by one tick SHALL return the next state together with a record of that tick. The record SHALL contain the tick number, the state before and after the tick, the events applied during the tick, the tasks created during the tick and the tasks finished during the tick.

#### Scenario: Tick with activity
- **WHEN** the simulation advances one tick in which an event is applied, a task is created and a task finishes
- **THEN** the record lists that event, that created task and that finished task, and its next state equals the returned state

#### Scenario: Tick without activity
- **WHEN** the simulation advances one tick in which nothing is applied, created or finished
- **THEN** the record contains empty lists for events, created tasks and finished tasks

### Requirement: Instant events appear in the record
An event applied during a tick SHALL appear in that tick's record, including an event that leaves the state at the end of the same tick because its effect has no duration.

#### Scenario: Instant event leaves the state
- **WHEN** an event without an expiry is applied during a tick
- **THEN** the returned state no longer contains the event and the tick record still does

### Requirement: Producing a record has no side effects
Advancing a tick SHALL NOT modify the previous state and SHALL NOT call any recorder. The previous and next states in the record SHALL be the actual states, not copies that differ from them.

#### Scenario: Previous state unchanged
- **WHEN** the simulation advances a tick from a given state
- **THEN** that state is unchanged afterwards and equals the previous state in the record

### Requirement: Recorders receive the run in order
Every registered recorder SHALL be told when a run starts, with run metadata and the initial state, SHALL receive each tick record in tick order, and SHALL be told when the run ends. Each recorder SHALL receive the same records.

#### Scenario: Two recorders
- **WHEN** two recorders are registered and a run of three ticks completes
- **THEN** each recorder was told of the start once, received records for ticks 1, 2 and 3 in that order, and was told of the end once

### Requirement: A failing recorder does not stop the run
When a recorder throws, the failure SHALL be reported, and the simulation and the other recorders SHALL continue unaffected.

#### Scenario: One recorder throws
- **WHEN** one of two registered recorders throws while receiving a tick record
- **THEN** the failure is reported, the other recorder still receives that record, and the run continues with the next tick

### Requirement: Recording does not influence the simulation
The sequence of states of a run SHALL be identical whether zero, one or several recorders are registered.

#### Scenario: Same states with and without recorders
- **WHEN** the same run is executed once without recorders and once with a recorder
- **THEN** every tick's resulting state is equal in both runs

### Requirement: In-memory recorder keeps full frames
The in-memory recorder SHALL keep the initial state and one frame per tick, in tick order. A frame SHALL contain the tick number, the state after the tick, the events applied, the tasks created and the tasks finished.

#### Scenario: Frames after a run
- **WHEN** a run of three ticks completes with the in-memory recorder registered
- **THEN** it holds the initial state and three frames for ticks 1, 2 and 3, each with the state after that tick and that tick's events and tasks

#### Scenario: Frames are unaffected by later ticks
- **WHEN** the run continues after a frame was recorded
- **THEN** the earlier frame's state and event list are unchanged
