# Spec Delta

## ADDED Requirements

### Requirement: Inputs can change the visitors and create tasks
`SimInput` SHALL also have `visitor_change` (a whole number of visitors, positive or negative) and `create_task` (a stall id). Each SHALL become one event of the same kind in the tick's events, after the producers' events and in the order of the inputs, with an id drawn from the rng like the other input events. A tick without such inputs SHALL behave as before.

#### Scenario: Visitors arrive by input
- **WHEN** a tick gets the input `visitor_change` with 5
- **THEN** its events contain a `visitor_change` event with delta 5 after the producers' events, and the visitors in the next state are 5 higher than without it (not below zero)

#### Scenario: Task by input
- **WHEN** a tick gets `create_task` for a stall that exists
- **THEN** its events contain a `task_create` event for that stall
