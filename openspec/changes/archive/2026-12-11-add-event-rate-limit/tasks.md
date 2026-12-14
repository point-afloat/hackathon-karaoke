# Tasks

Commands from `apps/server`: `npx tsc --noEmit`, `npx vitest run`. The user asked not to be asked between tasks; stop only for a contradiction with the specs, an unexpected failure, or real secrets. Never read `.env` files or print tokens.

## 1. The limiter

- [x] 1.1 Add `rateLimit.ts` (`createTokenBuckets`, `DEFAULT_EVENT_LIMITS`). Verify: tests with a fake clock show a burst up to capacity, then refusals with a sensible `retryAfterMs`, refill over time capped at capacity, independent keys, full buckets pruned, and refusal of new keys at `maxKeys`.

## 2. The endpoint

- [x] 2.1 Use it in `handleEvent` (order: token, global, body, per player) with `eventLimits` in `MarketServerOptions`. Verify: tests show 429 with `Retry-After` and no queued input, other players unaffected, recovery after time passes, 401 for a wrong token without using a bucket, a flood refused before the body is read, and the existing hook tests unchanged.

## 3. Check

- [x] 3.1 Run `npx tsc --noEmit` and `npx vitest run` in all four packages and `openspec validate add-event-rate-limit`. Verify: all succeed.
