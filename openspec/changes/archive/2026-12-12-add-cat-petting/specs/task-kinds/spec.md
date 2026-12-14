# Spec Delta

## ADDED Requirements

### Requirement: Cats can be petted
A task of kind `pet_cat` SHALL have value 2, effort 5 and a duration of 10 ticks, and carry a `cat` key, `white` or `black`. Each tick a petting task SHALL be created with a chance of 0.0006, while fewer than 2 petting tasks are open, for a cat that has no open petting task. A finished petting task SHALL give its assignee 10 stamina, never above the maximum, and pay its value in coins like any task.

#### Scenario: At most two open
- **WHEN** two petting tasks are open
- **THEN** no further petting task is created

#### Scenario: Not the same cat twice
- **WHEN** a petting task is created while another is open
- **THEN** it is for the other cat

#### Scenario: A breather
- **WHEN** an elf with 50 stamina finishes a petting task
- **THEN** it has 60 stamina, and with 95 stamina it has 100

#### Scenario: Players can rank it
- **WHEN** a player's preferences name `pet_cat` in the order or in the refused list
- **THEN** the preferences are valid and the elf follows them like for any kind
