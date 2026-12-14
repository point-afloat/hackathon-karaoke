# Spec Delta

## ADDED Requirements

### Requirement: Visitors can need a helping hand
A task of kind `help_visitor` SHALL have value 2, effort 15 and a duration of 15 ticks, and carry a `problem` key from a fixed list of at least 12. Each tick, a help task SHALL be created with a chance of 0.00004 per visitor, while fewer than 3 help tasks are open, with a problem that no open help task has. A finished help task SHALL add 2 visitors, and pays its value in coins like any task.

#### Scenario: More visitors, more problems
- **WHEN** the chance is computed with 60 visitors and with 15 visitors
- **THEN** it is four times as high with 60

#### Scenario: At most three open
- **WHEN** three help tasks are open
- **THEN** no further help task is created

#### Scenario: No same problem twice at once
- **WHEN** a help task is created while others are open
- **THEN** its problem differs from the problems of the open ones

#### Scenario: A happy visitor
- **WHEN** a help task finishes in a market with 20 visitors
- **THEN** the market has 22 visitors, before the slow drift of that tick

#### Scenario: Players can rank it
- **WHEN** a player's preferences name `help_visitor` in the order or in the refused list
- **THEN** the preferences are valid and the elf follows them like for any kind
