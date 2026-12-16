# Design

## Decisions

**1. The kind joins the table.** `TASK_KINDS.pet_cat = { value: 2, ticks: 10, effort: 5 }`, `TASK_KIND_NAMES` gains `"pet_cat"`, and a `CAT_NAMES = ["white", "black"]` list holds the keys. Coins, stamina, ranking and the preferences validation all read the table, so they need nothing else. `SimTask.cat?` holds the key.

**2. The producer.** `CatTaskProducer` runs after the polish and decorate producers: on a chance of `PET_CHANCE = 0.0006`, while fewer than `MAX_OPEN_PETS = 2` are open, it picks a cat without an open petting task. Two cats, so at most two open, and a cat is never wanted twice.

**3. The effect.** A finished petting task adds `PET_STAMINA = 10` to the petter, capped at `STAMINA_MAX`, in the worker step that already handles finished tasks and coins. The petter is the task's assignee.

**4. Where the cats are.** `catPosition(cat, seconds)` in `layout.ts` is a pure function. Each cat follows a loop of waypoints over the open ground (away from stalls, the tent and the tree foot, using the existing `AVOID` rectangles), walks between them at about 6 px/s, and sits for a while at each (a long pause, with its own length per cat). Pure in time like `visitorPosition`, so no state is needed. Waypoints are checked by a test: none is inside an avoided rectangle.

**5. Petting stops the cat.** While a petting task for a cat is being worked on (a task with an assignee in the view), that cat is shown sitting where it is: the scene model hands `drawAnimals` the set of cats that are being petted, and for those the viewer keeps the place the cat had when the work began. Simplest rule that works: a cat being petted uses `catPosition(cat, startSeconds)`, where `startSeconds` is remembered by the scene loop the first frame it sees the task assigned. A heart rises above it (the heart sprite of the tent cat).

**6. Elves go to the cat.** `buildScene` gives the worker the target of the cat for a `pet_cat` task, stood beside it; the walker follows while the cat is still walking. A task whose key the viewer does not know has no target and the elf waits at its idle place.

**7. Words.** `narrate.ts` gets texts for a created and a finished petting task, by cat key; an unknown key says nothing.

## Risks / Trade-offs

- The cat's place depends on the clock of the viewer, so two viewers see the cat in the same place only if their time agrees; replay of a finished day shows cats for the replay time. Accepted: nothing about the cats is game state.
- An elf chasing a walking cat can look silly; the cat sits still while being petted, and walks slowly, so the elf catches up.
- Cats and stalls overlap in the picture until depth ordering is done; the cats keep to open ground meanwhile.
