## ADDED Requirements

### Requirement: An elf counts its hints
An elf SHALL be able to carry `hints`, the number of hints it has bought, with a missing number meaning 0, so states of older days stay valid. Coins SHALL also be spent by a valid hint purchase, by exactly its price, and never below zero.

#### Scenario: An older state
- **WHEN** a state has elves without `hints`
- **THEN** a tick advances it as before
