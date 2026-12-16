# Design

## Context

`handleEvent` in `apps/server/src/server.ts` checks the token, reads up to 8 KB, parses and pushes an input. Requests are handled on one thread, so a limiter needs no locking. The server already takes an injectable `now`.

## Decisions

**1. A token bucket, pure and clock-injected.** `rateLimit.ts` exports `createTokenBuckets({ capacity, perSecond, now, maxKeys })` with `take(key): { ok: true } | { ok: false, retryAfterMs }`. A bucket stores its tokens and the time of the last refill; `take` first adds `elapsed * perSecond` (capped at capacity), then removes one token if there is at least one. Bursts are allowed; the sustained rate is `perSecond`. The global limiter is the same thing with one fixed key.

**2. Where the checks sit.** After the token check, so unauthenticated callers cannot drain a player's allowance. The global take comes before reading the body so a flood is refused cheaply; the per-player take comes after parsing, because the key is in the body. A rejected call is answered with `429 { error: "too many events" }`, `Retry-After` and `cache-control: no-store`, and the request body is discarded with `req.resume()`.

**3. Keying by `player`.** The shared token means all callers look alike, and the player name is the only identity in the event. Lowercase it so case changes do not make new buckets. A caller can invent player names to get fresh buckets; the global bucket and the key cap bound that.

**4. Bounded memory.** When the map holds more than 200 keys, `take` first removes buckets that have refilled to capacity (they carry no information). If the map is still at `maxKeys` (1000), a new key is refused with `retryAfterMs` of one second.

**5. Defaults in one place.** `DEFAULT_EVENT_LIMITS` in `rateLimit.ts`; `MarketServerOptions.eventLimits` can override either bucket for tests.

## Risks / Trade-offs

- **A dropped `SessionEnd` leaves a worker in the market.** It only happens after a burst of more than 30 calls from one player; the hook client retries on 429. Worker lifetime is also bounded by the sim's own rules.
- **One noisy player cannot starve the others** because of the per-player buckets, but a deliberate flood with many player names can fill the global bucket for a while. Accepted: the token holder is trusted, and this protects the server, not the players from each other.
