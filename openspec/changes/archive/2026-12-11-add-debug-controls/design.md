# Design

## Context

Inputs are an argument of the tick (`nextSimState(prev, inputs)`); `inputsToEvents` turns each into an event; `EventSystem.applyEvents` applies events; tasks normally come from `StallTaskProducer`. The server queues hook inputs in an `InputQueue` and drains it each tick. See proposal.md for scope.

## Goals / Non-Goals

**Goals:** make any of the four things happen by hand, locally, and see it in the scene, the log, the frames and the day file.
**Non-Goals:** see proposal.md.

## Decisions

**1. The new inputs become events, so nothing is invisible.**
`visitor_change` reuses the existing event type (an instant event, like the producer's), `create_task` becomes the new `task_create` event. Both are in `record.events`, in the frames and in the file. Anything done by hand shows in the replay of that day; there is no side channel.

**2. `task_create` is applied in `EventSystem.applyEvents`, in the same place as the worker events.**
It adds `{ id, type: "refill", stallId, ticksToFinish: REFILL_TICKS }` to `SimTasks`. The id is the event's id (drawn from the rng), so the same input gives the same task. The refill length is shared with `StallTaskProducer` by exporting the constant. Applying happens before the task producers run in the same tick, so the producer's "no open refill for this stall" check already sees it and does not add a second one. The new case checks the same rule itself for the unknown-stall and duplicate cases.

**3. A debug action maps to an input in one pure function.**
`debugActions.ts`: `parseDebugBody(text) -> { ok, input } | { ok: false, error }`, and `add_worker` draws a random worker id with `randomUUID`. Pure parsing, tested without a server. Limits: visitors at most 100 in absolute value, whole numbers only, ids must be UUIDs.

**4. Test mode is an option, a startup check and a flag in the snapshot.**
`createMarketServer({ debug: true })`. `main.ts` sets it from `DEBUG_CONTROLS=1`. `createMarketServer` throws when `debug` is on and `host` is not `127.0.0.1`, `::1` or `localhost`. The snapshot carries `debug: true` only when on, so a viewer knows to show the panel.

**5. No token, but a browser cannot be tricked into calling it.**
The real day has no test mode, so the token is not needed here, and asking for one would make the panel need it. The danger on a local machine is another web page in the same browser posting to `http://127.0.0.1:8080`. Two checks stop that: only `application/json` is accepted (a cross-site page cannot send it without a preflight, which the server does not answer), and an `Origin` header that is present must equal the server's own address. A third check stops DNS rebinding (a hostile name that resolves to 127.0.0.1, which would make Origin and Host match): the `Host` header must itself be a loopback name (`127.0.0.1`, `localhost`, `[::1]`). Same-origin fetches from the viewer pass; `curl` has no `Origin` and passes.

**6. The panel is a small separate module.**
`debugPanel.ts` builds the actions from the button presses (pure) and `viewer.ts` posts them and shows the answer. It is created only when the live feed's snapshot says `debug`. The list of elves to remove comes from the current tick view.

## Risks / Trade-offs

- **It edits the sim's event handling.** → Additive: a new case; every existing test must keep passing, and a test shows a tick without these inputs is unchanged.
- **Running with test mode by mistake on the real day.** → It is off unless `DEBUG_CONTROLS=1`, refuses non-loopback hosts, and prints a line at start saying it is on. Behind a proxy on the same machine it would still pass the loopback check: the start message and README of the change say not to set it on the real day.
- **Manual events in a day file.** → Intended: they are in the frames, and a resumed or replayed day reproduces them.
