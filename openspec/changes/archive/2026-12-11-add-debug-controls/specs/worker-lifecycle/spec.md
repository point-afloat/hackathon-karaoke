# Spec Delta

## ADDED Requirements

### Requirement: A task can be created by an event
Applying a `task_create` event SHALL add a refill task for the named stall, with the refill length the stall task producer uses, so that a worker can pick it up in the same tick. A task for an unknown stall, or for a stall that already has an open refill task, SHALL change nothing.

#### Scenario: Idle worker takes the new task
- **WHEN** a tick gets `task_create` for an existing stall with no open refill task and an idle worker exists
- **THEN** the task is in the tick's created or open tasks and the worker is assigned to it

#### Scenario: Duplicate task
- **WHEN** the stall already has an open refill task and `task_create` arrives for it
- **THEN** no second task is added
