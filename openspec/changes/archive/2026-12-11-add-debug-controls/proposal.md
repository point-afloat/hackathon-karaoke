# Proposal

## Why

To try the market out (the scene, the log, the workers, a resume) without a team of Claude Code sessions, the developer needs to make things happen by hand: add and remove elves, make visitors arrive or leave, and create tasks. Elves can already be added and removed through the hook endpoint, but only with a token and a made-up session; events and tasks cannot be created from outside at all. This must exist only in a local test mode and never on the real day's server.

## What Changes

- Two new sim inputs: `visitor_change` (a number of visitors arrive or leave) and `create_task` (a refill task for a given stall). Each becomes an ordinary event in the tick's record, so it is in the frames and appears in replays and in the event log. `worker_join` and `worker_release` stay as they are.
- A new event `task_create` that adds a refill task for the stall when applied. A task for an unknown stall, or a stall that already has an open refill task, changes nothing.
- A test mode of the server, off by default, switched on with `DEBUG_CONTROLS=1`. It refuses to start unless the server listens on a loopback address, so it cannot be reached from another machine.
- With test mode on: `POST /api/debug` takes `{ action, ... }` and queues the matching input. Actions: `add_worker`, `remove_worker`, `visitors`, `create_task`. It needs no token (it is local), but it refuses requests that come from another web page (an `Origin` that is not the server's own) and anything but JSON.
- With test mode on, the snapshot says so, and the viewer shows a "Test controls" panel: add elf, remove elf (pick one), more or fewer visitors, a refill task for the stall. With test mode off, the endpoint answers 404 and the panel is not shown.

## Capabilities

### New Capabilities
<!-- None. -->

### Modified Capabilities
- `sim-input`: two more input kinds.
- `worker-lifecycle`: a task can be created by an input (the task event).
- `market-server`: the test-mode endpoint and its restrictions.
- `run-viewer`: the test controls panel.

## Impact

- Code: `packages/sim` (`SimInput`, `inputsToEvents`, `SimEvent`, `EventSystem`, `formatTick`), `apps/server` (`server.ts`, `main.ts`, a new `debugActions.ts`), `apps/viewer` (`narrate.ts`, `recording.ts`, `index.html`, `viewer.ts`, a new `debugPanel.ts`).
- This adds to the sim's event handling (`EventSystem.applyEvents`), which is your own logic. The addition is a new case only: no existing case, producer or rule changes, and a tick without these inputs behaves exactly as before.
- Recording and replay: the new inputs become events in the frames, like any other event. A recorded day that used test controls replays the same way. The frame shape and `SCHEMA_VERSION` do not change; the event union gains `task_create`, and the viewer's own types and `narrate` must know it.

## Out of Scope

- Any use on the real day: no token variant, no remote access, no "admin" role.
- Editing stalls (stock, adding stalls) and creating other task types; there is only the refill task.
- Controlling the clock (pause, speed, jump to a tick).
- Making the controls available in file (recording) mode: there is nothing to send to.
