# Design

## Decisions

**1. The kind joins the table.** `TASK_KINDS.help_visitor = { value: 2, ticks: 15, effort: 15 }` and `TASK_KIND_NAMES` gains `"help_visitor"`. Everything that reads the table (coins, stamina, ranking, the preferences validation) works without further change; refill and polish keep their values, so the default order by value becomes decorate, polish, help, refill.

**2. The problem is a key.** `VISITOR_PROBLEMS` is a list of keys in `types/visitorProblems.ts`. `SimTask.problem?` holds one. The sim never sees the text.

**3. The producer.** `VisitorHelpTaskProducer` runs after the polish and decorate producers. It draws the chance first (`visitors x HELP_CHANCE_PER_VISITOR`), then, only on a hit and below `MAX_OPEN_HELP = 3`, picks a problem that is not on an open help task and makes the task.

**4. The effect.** A finished help task adds `HELP_VISITORS = 2` visitors in the end of tick step, next to the decoration count. It is not an event, since the finished task is already in the tick record.

**5. The text.** `narrate.ts` gets a table `PROBLEM_TEXT: Record<string, { posted: string; solved: (elf: string) => string }>`; a task without a text, or an unknown key, says nothing. It reads created and finished tasks from the tick record.

## Risks / Trade-offs

- Four workers and a growing list of kinds: if everyone prefers decorating, help tasks wait. The cap of 3 keeps the list short.
- Twelve problems repeat within a day; the list can grow, it is data.
