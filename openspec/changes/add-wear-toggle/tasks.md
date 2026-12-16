# Tasks

## 1. The sim and the server

- [x] 1.1 Add the input `set_worn`, the event `worn_set`, `whyNotWorn` in `goods.ts`, the conversion and the effect, and the monitor line. Verify: `npx vitest run` and `npx tsc --noEmit` in `packages/sim` pass, with tests for on, off, a good not bought, a boost, an unknown elf, doing it twice, a purchase still wearing at once, and the same tick buying and taking off.
- [x] 1.2 Add `POST /api/wear` to the purchase routes. Verify: `npx vitest run` and `npx tsc --noEmit` in `apps/server` pass, with tests for 401, 403, 415, 429, a body naming another player, 409 for each reason and the 200 path with the queued input.

## 2. The viewer

- [x] 2.1 Add the checkboxes to the elf customizer with a pure helper in `shop.ts` and the call to the route. Verify: `npx vitest run` and `npx tsc --noEmit` in `apps/viewer` pass, with tests for the rows (owned, worn, none owned) and the request; then a screenshot of the customizer.

## 3. Check

- [x] 3.1 Sync the specs, run all packages and `openspec validate --specs`. Verify: all green.
