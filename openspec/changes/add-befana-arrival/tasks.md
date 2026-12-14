## 1. The sim

- [x] 1.1 Add `SimState.befana`, the `befana_arrive` event, its duration constant, making it in the opening step in the tick the market opens, removing it when the tick reaches `endTick`, and the `formatTick` line. Verify: `npx vitest run` and `npx tsc --noEmit` in `packages/sim` pass, with tests that it comes once with `open_market`, not for an open market or a state without `market`, that `endTick` removes it, and that an old state behaves as before.

## 2. The viewer: her figure

- [x] 2.1 Read `befana` in `recording.ts`, `view.ts` and `sceneModel.ts`, and add her phases (walking in, calling, walking out), her place in front of the tree clear of every solid, and her handwritten lines picked by tick in `layout.ts` and a new `befana.ts`. Verify: `npx vitest run` and `npx tsc --noEmit` in `apps/viewer` pass, with tests for each phase, the place not being inside a stall, the tent or the tree, and the line being a function of the tick.
- [x] 2.2 Draw her (poses, facing, depth, bubble) with the placeholder figure when the atlas has no `befana_*` sprites, wire the walker in `viewer.ts`, add the ticker line and a "Befana" test control. Verify: tests for the sprite fallback and the bubble only while she calls, then screenshots at the start, in the middle and at the end of a visit from a test server; the missing sprite names are listed in the report.

## 3. The surprise and the order

- [x] 3.1 Add the surprise panel (opens while `befana` is in the state for a signed-in player without a brief, can be closed, "Take my surprise" uses `POST /api/brief`, then shows the brief and Continue) and chain the order intro, wait, surprise, creator, guide. Verify: tests that it opens only for a signed-in player without a brief while she is there, never with sign-in off, that the button sends one draw request, that nothing of the brief is kept outside the panel, and that each step is skipped when it does not apply; plus a screenshot of the panel before and after taking it.
- [x] 3.2 Say in the tent's texts and in `docs/design.md` that the tent belongs to her daughter. Verify: a search for the old wording finds nothing in `apps/viewer/src` or `docs`, and `npx vitest run` in `apps/viewer` passes.

## 4. The art and the check

- [x] 4.1 Cut her sheet into the atlas (`assets/source/befana.png`, front, back, left, right and calling poses) when it is delivered, and run all packages. Verify: the atlas has every `befana_*` sprite the code asks for, `npx vitest run` passes in every package, and `openspec validate --specs` passes.
