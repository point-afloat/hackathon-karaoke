# Proposal

## Why

A cosmetic bought at a stall is put on the elf for good. Players want to own the things and choose to wear them or not, from the elf customizer where they already choose the look and the colours.

## What Changes

- A new input `set_worn { workerId, itemId, on }` and its public event `worn_set` put a cosmetic the elf has bought on or take it off. It changes nothing for a good the elf has not bought, for a good that is not a cosmetic, or for an elf that does not exist.
- `wears` now means what the elf wears at the moment; what it owns is what `bought` says. A purchase still puts the cosmetic on at once.
- A route `POST /api/wear { itemId, on }` for signed-in players, for their own elf only.
- The elf customizer lists the cosmetics the player owns as checkboxes: ticked is worn.

## Capabilities

### Modified Capabilities
- `sim-input`: the input `set_worn`.
- `worker-lifecycle`: what an elf wears is a choice among what it owns.
- `market-server`: the route `POST /api/wear`.
- `market-hud`: the checkboxes in the elf customizer.

## Impact

- Code: `packages/sim` (`SimInput`, `SimEvent`, `inputsToEvents`, `EventSystem`, `goods`, `formatTick`), `apps/server/src/purchase/routes.ts`, `apps/viewer` (`viewer.ts`, `shop.ts`) and their tests.
- Recording and replay: a new input and event; old recordings stay valid (an elf that bought a cosmetic wears it, as before). No secret is involved.

## Out of Scope

- Selling or giving away goods, boosts (they are used up when bought), new goods, and anything about the pictures of the cosmetics.
