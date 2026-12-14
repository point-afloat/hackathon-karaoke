# Tasks

Commands run from the named package folder. Use `npx tsc --noEmit` and `npx vitest run` (the `test` script is watch mode).

## 1. The sim (`packages/sim`)

- [x] 1.1 Add `systems/market/Service.ts` with `serviceScore`, `targetVisitors`, `visitorStep` and the constants. Verify: tests show the score 1 for full stalls with nothing waiting, 0 for empty stalls all waiting, 0.5 without stalls, the weights, a score always within 0..1, the target 5 at score 0 and 60 at 1, and the step: rising towards a higher target, falling towards a lower one, at most 4, at least 1 for a non-zero gap, 0 at the target, never overshooting.
- [x] 1.2 Add `service?` to `SimState` and apply the score and the drift at the end of `nextSimState`; show the score in the console line when present. Verify: tests show the score in every state after tick 1 and none in the initial state (the exact JSON for seeds 1 and 1729 unchanged), visitors rising with good service and falling with poor service, never below 5 from the drift, a gust settling back, the same seed giving the same run, and over 2000 ticks the visitors staying within 5 and 60 plus a gust.

## 2. The viewer (`apps/viewer`)

- [x] 2.1 Read the score (optional in the viewer's types, in `tickView` and the scene model) and draw the cheer meter in the HUD. Verify: tests show the stars lit in proportion (0, 0.5, 1), no meter without a score, and no throw; `npx tsc -p tsconfig.build.json` leaves no sim path in `dist`.
- [x] 2.2 Watch it for real: run the server with a fast tick for about a minute, sample `/api/state`, and look at a screenshot. Verify: the visitors settle at a level that matches the score, the meter shows, and the visitors stay within the limits.

## 3. Check

- [x] 3.1 Run the whole check: `npx tsc --noEmit` and `npx vitest run` in `packages/sim`, `packages/shared`, `apps/viewer`, `apps/server`, and `openspec validate add-market-service`. Verify: all succeed.

## Workflow follow-up

- Archive the change after review.
