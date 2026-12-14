# Spec Delta

## MODIFIED Requirements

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
