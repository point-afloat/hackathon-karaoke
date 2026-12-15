## ADDED Requirements

### Requirement: What an elf wears is a choice among what it owns
An elf owns the cosmetics it has bought (its `bought` counts) and wears some of them (`wears`, missing meaning none). Buying a cosmetic SHALL put it on, and `set_worn` SHALL then put it on or off without touching coins, stock or `bought`.

#### Scenario: Bought and put on
- **WHEN** an elf buys a green hat
- **THEN** it owns the hat and wears it

#### Scenario: Taken off, still owned
- **WHEN** the elf takes the hat off
- **THEN** it still owns the hat (a second purchase is refused as already bought) and wears no hat
