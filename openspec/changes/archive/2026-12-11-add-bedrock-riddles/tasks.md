# Tasks

Commands from `apps/server`: `npx tsc --noEmit`, `npx vitest run`. The user asked not to be asked between tasks; stop only for a contradiction with the specs, an unexpected failure, or real secrets. Never read `.env` files and never print the token.

## 1. The riddle maker

- [x] 1.1 Add `briefs/riddleMaker.ts`: the `RiddleMaker` type, `templateMaker`, `checkRiddle(text, brief)` (clean, length, no part text) and `withFallback(primary, log)`. Verify: tests show control characters removed, too short and too long refused, each part text refused case-insensitively, and the fallback used when the primary throws, times out in time, returns nonsense, or returns a rejected riddle.
- [x] 1.2 Make the draw route await a riddle maker (default template). Verify: the existing route tests still pass, and a new test shows an injected maker's riddle is stored and a failing one gives the template.

## 2. Bedrock

- [x] 2.1 Add `briefs/bedrockConfig.ts` (`loadBedrockConfig(env)`) and `briefs/bedrock.ts` (the Converse call, prompt, JSON extraction). Verify: tests with a fake fetch show the URL (region, encoded model id), the bearer header, a body with the parts and no login or id, the riddle taken from a clean answer and from an answer with text around the JSON, and refusal of a bad region, a bad status, a bad shape, a timeout and a network error.
- [x] 2.2 Prove the token stays secret: a test with a fetch that echoes the request into every answer checks that no response, log line or stored value holds the token. Verify: the test passes.
- [x] 2.3 Wire it in `main.ts` (the three variables, the on/off start line naming what is missing, never values). Verify: `npx tsc --noEmit`, and a real run without the variables showing the "template riddles" line.

## 3. Check

- [x] 3.1 Run `npx tsc --noEmit` and `npx vitest run` in all four packages and `openspec validate add-bedrock-riddles`. Verify: all succeed.
- [x] 3.2 Add the Bedrock settings and how to try it once to `apps/server/SIGN_IN.md`. Verify: it names the variables and contains no secret.

## Workflow follow-up

- Archive the change after review.
