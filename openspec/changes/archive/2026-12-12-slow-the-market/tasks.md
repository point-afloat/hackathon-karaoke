# Tasks

## 1. Slow the market

- [x] 1.1 Slow the visitor drift, the sales and the random events as constants. Verify: `npx tsc --noEmit` and `npx vitest run` pass in `packages/sim`; a three-hour run shows the market filling over about an hour and a stall lasting for many minutes.
- [x] 1.2 Check the whole repository and the specs. Verify: all packages pass, `openspec validate slow-the-market` succeeds.
