## 1. Sim: catalogue and effects

- [x] 1.1 Add `packages/sim/src/goods/goods.ts` (the starting set and shelves of the design) and `checkGoods`, which checks it (ids unique, kind known, price 1 to 20, shelves name known items); tests for the check and for which stall offers what (`cd packages/sim && npx vitest run goods`, shows the new tests passing).
- [x] 1.2 Add the worker fields `wears` and `sluggishUntilTick`, the `buy_item` input and a purchase event with its validation in `inputsToEvents`; apply it in the event system (coins, stock, stamina, wears, sluggish); tests for each refusal and each effect (`cd packages/sim && npx vitest run input events`, passes).
- [x] 1.3 Make `completeWork` slow tasks of a sluggish assignee (and keep the treat's double, so both cancel); tests with a treat, with sluggish, with both, and with old states without the fields (`cd packages/sim && npx vitest run workers`, passes). Then `npx tsc --noEmit` in `packages/sim` shows no errors.

## 2. Server

- [x] 2.1 Add `apps/server/src/purchase/routes.ts`: `POST /api/purchase` (session, same origin, rate limit, checks against the current state, reasons as 409) and `GET /api/goods`; wire it in `server.ts`; tests for 401, 403, 429, 409 reasons, 200 and the pushed input (`cd apps/server && npx vitest run purchase`, passes; `npx tsc --noEmit` clean).

## 3. Viewer

- [x] 3.1 Draw cosmetics and the sleepy look from the frame; tests that they come from the selected frame only and that an unknown cosmetic draws nothing (`cd apps/viewer && npx vitest run`, passes).
- [x] 3.2 Add the goods list with Buy buttons to the stall interior, the coins on the player cards and the ticker messages; tests for the disabled reasons and the signed-out view (`cd apps/viewer && npx vitest run && npx tsc -p tsconfig.build.json`, passes and rebuilds `dist`).

## 4. Close

- [x] 4.1 Ran a local server (temporary day file, fast ticks, debug on): an elf earned coins from finished refills, bought mulled wine and a scarf through `POST /api/purchase`, and the coins, the stock, `wears`, the sluggish fields and the slowed task (0.5 a tick) showed in the state and the day file. The click on the page itself was not run here.
- [x] 4.2 Sync the specs, run `openspec validate --specs`, and run all package tests and type checks (`npx vitest run` and `npx tsc --noEmit` in each package, all pass).
