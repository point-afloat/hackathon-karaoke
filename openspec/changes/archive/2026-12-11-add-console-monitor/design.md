# Design

## Context

`runSim` hands a `TickRecord` (`tick`, `prev`, `next`, `events`, `createdTasks`, `finishedTasks`) to every registered `SimRecorder` (see the `sim-recording` spec). `main.ts` registers a `MemoryRecorder` and prints one line at the end. Stalls, tasks, events and workers are identified by random UUIDs only. `VisitorChangeProducer` writes `console.log("Change of Visitors")` during a tick. See proposal.md for motivation.

A worker is busy when some task names it as its assignee (`SimTask.assignee`, as in `WorkerSystem`); there is no separate flag.

## Goals / Non-Goals

**Goals:**
- Readable text output per tick, using only the tick record.
- Formatting that can be reused and tested without capturing console output.

**Non-Goals:**
- Real-time pacing, redrawing, colors or any terminal control codes.
- Handling stalls or workers appearing or disappearing; the current sim has fixed ones.

## Decisions

**1. A pure function does the formatting; the recorder only prints.**
`formatTick(record): string[]` returns the summary line followed by the change lines. `ConsoleMonitor.onTick` calls it and writes each line. Unit tests check exact lines without any I/O, and a later dashboard or web view can reuse the function. Alternative: format inside the recorder. Rejected because every test would need a captured destination and the logic could not be reused.

**2. Changes come from comparing `prev` and `next`, plus the record's lists.**
- Events: from `record.events`, which also holds events that already left the state.
- Visitors: `prev.visitors` against `next.visitors`.
- Stock: stalls matched by id between `prev` and `next`; only stalls present on both sides are compared.
- Tasks created and finished: from `record.createdTasks` and `record.finishedTasks`.
- Tasks assigned: a task in `next` whose assignee is set while it had none in `prev`, or that did not exist in `prev`.

An event line and a visitors line can both appear for the same tick. That is deliberate: the event says why, the state comparison says what happened (for example when the count was clamped at 0). Alternative: derive everything from the lists. Rejected because stock changes are not in any list.

**3. Summary line fields come from `next`.**
`t<tick>  visitors <n>  stall <id> stock <n>/<max> ...  tasks <total> (<assigned> assigned)  workers <total> (<busy> busy)`. Busy workers are counted as distinct assignees among `next.SimTasks`. Change lines are indented by six spaces and named by kind (`event`, `visitors`, `stall`, `task`).

**4. `shortId(id)` returns the first 4 characters.**
Display only; collisions are harmless because the output is never parsed. Alternative: show full UUIDs. Rejected as unreadable. Names will replace this when stalls and workers have them.

**5. Output goes through an injected `write(line)` function, default `console.log`.**
Passed to the `ConsoleMonitor` constructor. Tests inject an array push. No other options yet.

**6. Registered in `main.ts`; the producer's `console.log` is removed.**
`main.ts` creates both recorders and passes them to `runSim`, then prints its one-line summary. The producer's log line would otherwise interleave with the monitor output and duplicates what the monitor shows.

## Risks / Trade-offs

- **The summary line grows with the number of stalls.** → Acceptable with the current one or two stalls; revisit with a dashboard or an aggregate when the market has many.
- **Only stalls present on both sides are compared.** A stall that appears or disappears produces no change line. → Out of scope now; the worker and stall lifecycle changes should extend the comparison.
- **Stray `console.log` calls in future producers will again mix into the output.** → Producers should report through events; this change removes the only existing one.
- **The format is text for humans.** Nothing may parse it. → Stated here; a machine format belongs to a file recorder.
