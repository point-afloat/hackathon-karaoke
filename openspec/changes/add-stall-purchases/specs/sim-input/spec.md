## ADDED Requirements

### Requirement: A purchase is an input
The simulation SHALL accept an input `buy_item` with a worker id, a stall id and an item id, and turn it into one event of the tick only when it is valid under the purchase rules of the `stall-purchases` capability. An invalid one SHALL make no event. The event SHALL be recorded in the tick like other events.

#### Scenario: Recorded
- **WHEN** a tick is advanced with one valid `buy_item` input
- **THEN** its record lists one purchase event and the state shows the coins, stock and effect

#### Scenario: Invalid
- **WHEN** a tick is advanced with a `buy_item` for an unknown item
- **THEN** it makes no event
