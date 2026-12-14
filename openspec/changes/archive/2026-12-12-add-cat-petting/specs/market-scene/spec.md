# Spec Delta

## ADDED Requirements

### Requirement: Cats wander the market
The white and the black cat SHALL move slowly across the open ground of the plaza, pausing to sit, and SHALL never stand inside a stall, the tent or the tree. Each cat's place SHALL depend only on the time, so nothing about it is recorded. An elf with a petting task SHALL walk to the cat it pets and follow it. A cat being petted SHALL sit still and show a heart. A petting task with a cat key the viewer does not know SHALL leave its elf at its idle place.

#### Scenario: Cats move over time
- **WHEN** a cat's place is taken a minute apart
- **THEN** the two places differ, and every place on its route is on the open ground

#### Scenario: Cats keep out of stalls
- **WHEN** a cat's place is taken at many times over a day
- **THEN** it is never inside a stall, the tent or the tree's foot

#### Scenario: The elf goes to the cat
- **WHEN** a worker has a petting task for the black cat
- **THEN** its target is beside the black cat's place

#### Scenario: A cat being petted sits still
- **WHEN** a petting task for a cat has an assignee over several frames
- **THEN** the cat stays in one place and shows a heart

#### Scenario: An unknown cat
- **WHEN** a petting task has a cat key the viewer does not know
- **THEN** its elf waits at its idle place and nothing is drawn for it
