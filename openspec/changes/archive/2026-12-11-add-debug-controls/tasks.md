# Tasks

Commands run from the named package folder. Use `npx tsc --noEmit` and `npx vitest run` (the `test` script is watch mode). Work that adds an endpoint which changes the market counts as sensitive: stop after each task.

## 1. The sim (`packages/sim`)

- [x] 1.1 Add the inputs `visitor_change` and `create_task`, the event `task_create`, `inputsToEvents` cases, and the matching line in `formatTick`. Verify: tests show each input becoming its event after the producers' events in input order, ids drawn from the rng, and a tick without these inputs giving the same state and record as before.
- [x] 1.2 Apply `task_create` in `EventSystem.applyEvents` (export the refill length from the task producer and use it). Verify: tests show a task added for an existing stall, nothing for an unknown stall, nothing for a stall with an open refill task, an idle worker taking it in the same tick, and the producer adding no duplicate in that tick.
- [x] 1.3 Make visitor events from inputs work with the floor at zero. Verify: a test shows `visitor_change` of -50 on 10 visitors giving 0, and +5 giving 15.

## 2. The server (`apps/server`)

- [x] 2.1 Add `debugActions.ts` with `parseDebugBody`. Verify: tests show each action parsed into its input, `add_worker` getting a UUID, and rejection of an unknown action, a non-integer or over-limit visitor count, a non-UUID id and invalid JSON.
- [x] 2.2 Add the `debug` option: the loopback check at startup, the `debug` flag in the snapshot, and `POST /api/debug` with the 404 when off, the JSON-only and `Origin` checks, the size limit and the queueing. Verify: tests show 202 and the event in the next tick for each action, 404 when off, 400/403/413/415 cases, startup refusing a non-loopback host, and the flag in the snapshot only when on.
- [x] 2.3 Wire `DEBUG_CONTROLS=1` in `main.ts` with a clear start line. Verify: `npx tsc --noEmit`, and a real run with the flag where a `curl` adds an elf and creates a task and the console shows both.

## 3. The viewer (`apps/viewer`)

- [x] 3.1 Teach the viewer the new event (`narrate`, types) and the snapshot flag. Verify: tests show messages for `task_create` and for a visitor change from a test action, and the flag read by the live feed.
- [x] 3.2 Add `debugPanel.ts` and the panel in the page, shown only in live test mode. Verify: tests show the button presses becoming the right actions, and `npx tsc -p tsconfig.build.json` with no sim path in `dist`.
- [x] 3.3 Try it for real: start with `DEBUG_CONTROLS=1`, use the buttons through headless Chrome, and look at a screenshot. Verify: an added elf appears, a task makes it walk to the stall, visitors change, and the log lines show it.

## 4. Check

- [x] 4.1 Run the whole check: `npx tsc --noEmit` and `npx vitest run` in `packages/sim`, `packages/shared`, `apps/viewer`, `apps/server`, and `openspec validate add-debug-controls`. Verify: all succeed.

## Workflow follow-up

- Archive the change after review.
