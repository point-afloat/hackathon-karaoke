# Spec Delta

## ADDED Requirements

### Requirement: Inputs can light the tree and hang ornaments
The input `commit` with a worker id and a bin (the number of the 5-minute part of the market's day, 0 to 287) SHALL become a `tree_light` event that adds one to that worker's count for that bin in the tree. The input `hang_ornament` with a worker id SHALL become an `ornament_hang` event that adds an ornament naming that worker to the tree, keeping only the newest 24. Both SHALL be applied in the tick they are handed to, appear in its record, and be visible in `SimState.tree` (`commits`, `ornaments`) from that tick on. A `commit` with a bin outside 0 to 287 SHALL change nothing. The order of the keys of `commits` SHALL be the order in which workers first committed. The tree SHALL NOT change service, visitors, tasks or workers. A state without `tree` SHALL count as no commits and no ornaments.

#### Scenario: Commits are counted per worker and bin
- **WHEN** worker A commits twice in bin 108 and once in bin 109, and worker B once in bin 108
- **THEN** the tree's commits hold A: {108: 2, 109: 1} and B: {108: 1}, and the record holds four `tree_light` events

#### Scenario: Players keep their order
- **WHEN** worker B commits before worker A
- **THEN** B comes first in the tree's commits

#### Scenario: A bin out of range
- **WHEN** a `commit` arrives with the bin 288 or -1
- **THEN** the tree is unchanged

#### Scenario: Ornaments know who hung them
- **WHEN** `hang_ornament` is handed in for worker A and then for worker B
- **THEN** the tree's ornaments are A then B

#### Scenario: The oldest ornament leaves first
- **WHEN** a 25th ornament is hung
- **THEN** the tree holds 24 ornaments and the first one is gone

#### Scenario: Nothing else changes
- **WHEN** a tick with a `commit` and a tick without are compared
- **THEN** visitors, stalls, tasks and workers are the same apart from the tree
