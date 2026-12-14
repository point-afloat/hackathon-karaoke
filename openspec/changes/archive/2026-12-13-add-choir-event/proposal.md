# Proposal

## Why

The market has weather and boosts that only show as numbers or small effects. A choir that walks in through the gate, sings by the tree and walks out again is something people on the call can see and laugh about, and it fits the cozy, slow mood. The art is ready: four singers in six poses and a set of music notes.

## What Changes

- A new cozy event, `choir`: it happens at random (rarely), lasts about 35 to 50 ticks, brings a few visitors, and gives two stalls a short boost while it lasts.
- `SimState.choir` holds the running choir (when it started and when it ends), so a frame holds everything the viewer needs; it is missing when no choir is on. Only one choir runs at a time.
- The viewer draws four singers, outside the visitor crowd: they come in through the gate, walk round the stalls to a row in front of the tree, sing with floating music notes, and leave through the gate. Their places are chased with the same smooth walking as the other figures; the notes are a pure function of the clock.
- The narration says when the choir arrives and when it leaves.
- A "choir" button in the debug panel (only with `DEBUG_CONTROLS`) starts one, so it can be seen without waiting.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `cozy-events`: the new `choir` event, its effects, its chance and the new boost reason `choir_nearby`.
- `market-scene`: how the choir is drawn, its poses, its notes and its walk.

## Out of scope

- Sound or singing audio.
- A choir started by a player or by a hook event (it is random, with the debug button for testing only).
- Several choirs at once, or choirs with a different number of singers.
- Singers that are real visitors from the crowd; they are four extra figures with their own sprites.
- Any change to the cat, tree or stall drawing.

## Recording and replay

The tick record gets a new event kind (`choir`, plus up to two `stall_boost` events with the reason `choir_nearby`), and every frame's state carries `choir` while it runs, so a replay shows the choir from the frames alone, without the sim code. Old recordings have no `choir` and play as before. The state field is optional so a recorded day stays valid.
