## ADDED Requirements

### Requirement: Inputs can put an owned cosmetic on or off
The sim SHALL accept an input `set_worn { workerId, itemId, on }` that becomes the public event `worn_set`. The event SHALL be made only when the elf exists, the good is a cosmetic and the elf has bought it, and the sim SHALL check this again when it applies the event. Applying it with `on` true SHALL add the good to what the elf wears unless it is already there, and with `on` false SHALL remove it. Nothing else changes.

#### Scenario: Taking a scarf off and putting it on
- **WHEN** an elf that bought a red scarf gets `set_worn` off and then on
- **THEN** it wears no scarf after the first and the scarf again after the second

#### Scenario: Not bought
- **WHEN** `set_worn` names a cosmetic the elf has not bought, a good that is not a cosmetic, or an elf that does not exist
- **THEN** no event is made and nothing changes
