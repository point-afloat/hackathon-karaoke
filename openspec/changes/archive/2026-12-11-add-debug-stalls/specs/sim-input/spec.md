# Spec Delta

## ADDED Requirements

### Requirement: An input can add a stall
`SimInput` SHALL also have `add_stall` with an optional starting stock. It SHALL become one `stall_add` event, in input order after the producers' events, with an id drawn from the rng. Applying that event SHALL add a stall to the state with that id, the type "test", the same base attractiveness and maximum stock as the initial stall, and the given stock (the maximum when none is given, never above the maximum or below zero). A tick without such inputs SHALL behave as before.

#### Scenario: Add a full stall
- **WHEN** a tick gets `add_stall` without a stock
- **THEN** the next state has one more stall, with full stock, and the events contain `stall_add`

#### Scenario: A low stall gets its refill task
- **WHEN** a tick gets `add_stall` with stock 5 and an idle worker exists
- **THEN** the new stall gets a refill task in the following tick's task production, and a worker is assigned to it
