## ADDED Requirements

### Requirement: An elf can wear things and be sluggish
An elf SHALL be able to carry `wears` (cosmetic ids) and `sluggishUntilTick`. Missing fields SHALL mean nothing worn and not sluggish, so states of older days stay valid. An elf that leaves SHALL take them with it.

#### Scenario: An older state
- **WHEN** a state has elves without these fields
- **THEN** a tick advances it as before, and no elf is sluggish

### Requirement: Coins can be spent
The coins of an elf SHALL go down only by a valid purchase, by exactly its price, and SHALL never become negative. Earning coins SHALL work as before.

#### Scenario: Spend and earn
- **WHEN** an elf with 5 coins buys an item for 3 and then finishes a task worth 2
- **THEN** it has 4 coins
