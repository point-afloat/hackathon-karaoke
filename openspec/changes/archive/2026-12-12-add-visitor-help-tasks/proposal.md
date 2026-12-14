# Proposal

## Why

Every task so far is about stalls or the square. You want work that is about the visitors, and funny: helping visitors with absurd problems. It also ties the crowd to the work, as the design doc says ("stalls spawn work depending on how many visitors are currently at the market").

## What Changes

- **A new task kind `help_visitor`**, shown to players as "Lend a hand" (the key stays in English like the others). Value 2, effort 15, duration 15 ticks. A finished one sends a happy visitor home to tell friends: +2 visitors (a small, kind gust).
- **An absurd problem on each task.** The task carries a `problem` key from a fixed list in the sim (about 12 to start, e.g. a visitor who wants to return a snowman, one looking for the North Pole while standing under its signpost, one whose left mitten is on the right hand). The sim only stores the key; the viewer holds the funny text, so wording can change without touching recorded days.
- **Arising from the crowd.** Each tick a help task turns up with chance `visitors x 0.00004` (about 2 an hour at 15 visitors, 8 an hour at 60), at most 3 open at a time, the problem drawn from the rng and not repeating one that is already open.
- **Seen in the scene.** The message box announces a new problem ("A visitor wants to return a snowman") and the solution when it is finished ("Elf ... talked the snowman into staying"), using the problem key. Nothing new is drawn for the elf: it works like on other tasks.
- **Preferences just work.** The kind joins the list of kinds, so players can rank or refuse it, and it ranks by value like the others.

## Capabilities

### Modified Capabilities
- `task-kinds`: the new kind, its producer and its effect.

## Impact

- Code: `packages/sim` (`taskKinds.ts`, a problem list, a producer, the finish effect in `loop.ts`), `apps/viewer` (`narrate.ts` texts). The server needs nothing: the preferences route reads the kind list from the sim.
- Recording and replay: `SimTask` gains an optional `problem` key; a recorded day keeps it in the created and finished tasks, and a viewer shows the text for the key it knows and nothing for one it does not.

## Out of Scope

- Drawing the visitor with the problem, or a speech bubble naming it.
- Problems that depend on a stall, the weather or a particular visitor.
- Mini-games or choices (how to solve it).

## Assumptions to confirm

- Value 2, effort 15, 15 ticks, +2 visitors and the chance per visitor are first guesses and constants.
- "Lend a hand" is the label in the HUD; if you prefer another name (for example "Visitor Concierge"), only the label changes.
