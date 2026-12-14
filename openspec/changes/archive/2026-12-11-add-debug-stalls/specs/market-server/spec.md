# Spec Delta

## ADDED Requirements

### Requirement: The test mode can add a stall
With test mode on, `POST /api/debug` SHALL also accept the action `add_stall` with an optional whole-number `stock` between 0 and the stall maximum, and SHALL queue the matching input, answering 202. A stock that is not a whole number in that range SHALL be answered with 400.

#### Scenario: Add a low stall
- **WHEN** `{"action":"add_stall","stock":10}` is posted in test mode
- **THEN** the answer is 202 and the next tick has a `stall_add` event and one more stall
