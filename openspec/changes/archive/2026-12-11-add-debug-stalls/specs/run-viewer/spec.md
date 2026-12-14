# Spec Delta

## ADDED Requirements

### Requirement: Test controls can add stalls
The test controls panel SHALL have a button that adds a full stall and one that adds a low stall, each sending the `add_stall` action and showing the server's answer.

#### Scenario: Add a low stall
- **WHEN** "Add low stall" is pressed in test mode
- **THEN** an `add_stall` action with a low stock is sent
