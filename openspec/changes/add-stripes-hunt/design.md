## Context

The man in the striped hat is a named townie: `folk_stripes` at visitor figure index `STRIPES_INDEX` (24), so there is only ever one of him. He is drawn on each viewer by the viewer's own crowd (`Crowd` walkers), so his place is not shared between viewers. The sim already has `worker_treat` (twice as fast, glow, `treatUntilTick`) and the server maps a signed-in player to their elf with `workerIdFor(login)`. The ready route (`/api/ready`) is the model for a signed-in, same-origin, rate-limited POST.

## Decisions

1. **The server decides nothing about "first".** `POST /api/stripes` always queues `find_stripes { workerId }`; the sim ignores it when `state.stripes` is set. Two clicks in the same tick give one find, decided by the order of inputs in that tick. The route answers `202` either way; the viewer learns the outcome from the state.
2. **State and events.** `SimState.stripes?: { foundBy: UUID; tick: number }`. `find_stripes` becomes `stripes_found { workerId }` (only when not yet found), and, when that worker exists, a `worker_treat` with the new reason `stripes_found` and `durationTicks` 300 (a constant). The treat reuses the glow and speed rule that exists, so no new worker logic.
3. **Hidden once found.** `draw.ts` skips the figure at `STRIPES_INDEX` when the scene says he is found, so the figure list keeps its other looks. The viewer keeps his last place for the circle and the hop, then he walks to the gate and is gone (viewer state, like the singers).
4. **The effect is the viewer's, started by the event.** The viewer sees `stripes` appear in a frame (a different value than before, or the first frame of a replay after the find) and starts a 4 second effect at his last place: the red circle drawn as thin red blocks with a slight wobble (a pure function of the clock), eight sparkles flying out, a two-frame hop. A viewer that joins later than 4 seconds after the find sees no effect, only that he is gone.
5. **The click.** The viewer tests the pointer against his figure's box (the sprite's size plus 3 logical pixels on every side) in canvas coordinates, using the walker's current place. A click on anyone else, or a miss, does nothing. A click while the player is not signed in does nothing (sign-in off: nothing to do).
6. **The line.** "<name> found Waldo!" with the finder's display name from the players list, "Someone" when the elf is not known. It is a narration line of the `stripes_found` event like the others.
7. **Naming.** The code says `stripes` everywhere; only the ticker line says Waldo, as the team asked.

## Risks / Trade-offs

- **Hard to hit.** He is 8 by 20 logical pixels and walks. The 3 pixel margin helps; if it stays hard, the margin is one constant.
- **A player without an elf** (not joined yet) finds him but gets no treat. The line still names them. Accepted: it should not be a reason to join.
- **Stalls and the tent are open** while he walks; a click on them goes first to whatever is drawn in front (stalls and the tent already take clicks), and he is only clickable where no stall or the tent is. The click order is: back, tent, stalls, then him.
- **Late viewers miss the effect.** Accepted; the state shows that he is gone.
