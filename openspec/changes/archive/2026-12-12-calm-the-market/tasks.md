# Tasks

## 1. Calm the market

- [x] 1.1 Remove the stock bar and slow the viewer; lower the sim's event rates as constants. Verify: `npx tsc --noEmit` and `npx vitest run` pass in `packages/sim` and `apps/viewer`, and a test shows that a healthy stall draws only its sprite.
- [x] 1.2 Check the whole repository and the specs. Verify: all packages pass, `openspec validate calm-the-market` succeeds.
