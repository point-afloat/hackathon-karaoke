# Spec Delta

## ADDED Requirements

### Requirement: Popular stalls and treated elves show it
A stall with an active modifier above 1 SHALL show twinkling stars over it, and an elf with an active treat SHALL show a warm glow. Both SHALL be derived only from the selected position, so scrubbing back shows what was true then.

#### Scenario: Boost ends
- **WHEN** the position moves past the end of a boost
- **THEN** the stars are gone
