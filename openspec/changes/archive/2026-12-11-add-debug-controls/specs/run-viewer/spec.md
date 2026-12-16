# Spec Delta

## ADDED Requirements

### Requirement: Test controls in test mode
When the live snapshot says test mode is on, the viewer SHALL show a panel with buttons to add an elf, remove a chosen elf, add or remove visitors and create a refill task for the stall, each sending the matching debug action and showing whether the server accepted it. Otherwise, and in file mode, the panel SHALL not be shown.

#### Scenario: Panel hidden
- **WHEN** the snapshot has no test mode flag, or a recording file is opened
- **THEN** no test controls are shown

#### Scenario: Remove an elf
- **WHEN** an elf is chosen and "remove" is pressed
- **THEN** a `remove_worker` action for its id is sent, and the elf is marked as leaving once the next tick arrives
