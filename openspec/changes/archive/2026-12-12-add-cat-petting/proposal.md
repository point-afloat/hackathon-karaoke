# Proposal

## Why

You want a cozy task of its own: petting the cats. Today the two cats only stand in one place. You also want them to wander across the market over time, so petting means finding the cat where it is now.

## What Changes

- **A new task kind `pet_cat`**, shown to players as "Pet a cat". Low effort, low value, short: value 2, effort 5, duration 10 ticks. It carries a `cat` key (`white` or `black`). A finished one gives the petting elf 10 stamina back (never above the maximum): a breather that is also work.
- **Arising by chance.** Each tick a petting task turns up with chance 0.0006 (about 2 an hour), at most 2 open, and never two for the same cat.
- **Cats wander.** The white and the black cat walk slowly across the whole plaza, one after the other stopping to sit for a while, never inside stalls, the tent or the tree. Their place is a pure function of the time, like the visitors' places, so nothing is recorded and a replayed day shows them moving the same way for the same time of day.
- **Elves go to the cat.** An elf with a petting task walks to where that cat is now and follows it while it walks; the cat sits still while it is being petted, and shows a heart.
- **Words.** The message box says "The white cat wants a cuddle" when the task turns up and "Elf ... pets the white cat. Purr." when it is done.
- **Preferences just work.** The kind joins the list, so players can rank it or refuse it.

## Capabilities

### Modified Capabilities
- `task-kinds`: the new kind, its producer and its stamina effect.
- `market-scene`: wandering cats, and elves walking to the cat they pet.

## Impact

- Code: `packages/sim` (`taskKinds.ts`, a producer, the stamina effect when the task finishes), `apps/viewer` (`layout.ts` cat paths, `draw.ts` animals, `sceneModel.ts` target for the task, `narrate.ts`, the preferences labels). The server needs nothing: the preferences route reads the kinds from the sim.
- Recording and replay: `SimTask` gains an optional `cat` key. The cats' places are not recorded: the viewer works them out from the time, so a replay shows cats in plausible places for the time but not the exact places seen live. A viewer that does not know a key shows no cat and the elf stays idle at the gate.

## Out of Scope

- Cats in the sim (they have no state, hunger or mood).
- More cats than the two that exist, or other animals to pet (the pigeon).
- Players petting the cats by clicking in the plaza.
- Cats that react to weather or visitors.

## Assumptions to confirm

- Value 2, effort 5, 10 ticks, +10 stamina and the chance are first guesses and constants.
- The label "Pet a cat" in the preferences panel.
- Depth: cats should be drawn in front of or behind stalls by their feet, like all figures. That is the separate z-level change; cats work without it.
