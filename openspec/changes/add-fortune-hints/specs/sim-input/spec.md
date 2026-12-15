## ADDED Requirements

### Requirement: A hint purchase is an input
The simulation SHALL accept an input `buy_hint` with a worker id and turn it into one `hint_buy` event only when it is valid under the rules of the `fortune-hints` capability; the event SHALL be checked again when applied. An invalid input SHALL make no event.

#### Scenario: Recorded
- **WHEN** a tick is advanced with one valid `buy_hint`
- **THEN** its record lists one `hint_buy` event and the elf has fewer coins and one more hint
