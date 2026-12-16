# Proposal

## Why

`POST /api/event` is open to everyone who holds the shared hook token, and Claude Code fires a `PostToolUse` event after every tool call. One looping session, a buggy hook script or a leaked token could send thousands of calls a minute; each one is parsed and may queue a sim input. On the day the server also does the sign-in, the stream and the tombola, so the hook endpoint needs a cap.

## What Changes

- Two token buckets guard `POST /api/event`: a global one for the whole endpoint and one per player (the lowercased `player` from the body). A call that finds its bucket empty is answered `429` with a `Retry-After` header (whole seconds, at least 1) and has no effect: nothing reaches the sim.
- Defaults: per player a burst of 30 and 10 calls a second sustained; globally a burst of 100 and 50 a second. A team of five with several tool calls a second stays far below this.
- Order of checks: token first (a wrong token still gets 401 and does not use up anyone's allowance), then the global bucket, then the body is read and validated, then the per-player bucket. A bad body (400) counts against the global bucket only.
- The per-player buckets are held in a bounded map: full (idle) buckets are dropped, and at most 1000 players are tracked; beyond that a new player is answered 429.
- The limits can be overridden in `MarketServerOptions` (for tests and tuning); no new environment variable.

## Capabilities

### Modified Capabilities
- `hook-events`: the endpoint is rate limited.

## Impact

- Code: `apps/server/src/rateLimit.ts` (new, pure with an injected clock), `apps/server/src/server.ts`.
- No change to the sim, what is recorded per tick, the day file or replay: a limited call is dropped before it becomes an input, exactly like an invalid one.
- The hook client (next change) must treat 429 as "wait and retry" for session start and end.

## Out of Scope

- Limits on the other routes (sign-in, briefs, tombola): they need a session, and the tombola draw is serialised already.
- Limiting by network address (behind Sliplane's proxy every call has the proxy's address), banning, and a per-token limit (there is one token).
- Counting rejected 401 calls: the token is 128 random bits and cannot be guessed.
