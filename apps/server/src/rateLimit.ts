// Token buckets: a bucket holds up to `capacity` tokens and gets `perSecond` back every
// second. A call takes one token. Bursts are allowed; the sustained rate is `perSecond`.

export type BucketSettings = { capacity: number; perSecond: number };

export type EventLimits = { global: BucketSettings; perPlayer: BucketSettings; maxPlayers: number };

// A team of five with several tool calls a second stays far below this.
export const DEFAULT_EVENT_LIMITS: EventLimits = {
  global: { capacity: 100, perSecond: 50 },
  perPlayer: { capacity: 30, perSecond: 10 },
  maxPlayers: 1000,
};

export type Take = { ok: true } | { ok: false; retryAfterMs: number };

const PRUNE_ABOVE = 200;
const NEW_KEY_RETRY_MS = 1000;

export type TokenBuckets = { take(key: string): Take; size(): number };

export function createTokenBuckets(settings: BucketSettings & { now: () => number; maxKeys?: number }): TokenBuckets {
  const { capacity, perSecond, now, maxKeys = Infinity } = settings;
  const buckets = new Map<string, { tokens: number; at: number }>();

  const refilled = (bucket: { tokens: number; at: number }, time: number): number =>
    Math.min(capacity, bucket.tokens + (Math.max(0, time - bucket.at) / 1000) * perSecond);

  function prune(time: number): void {
    for (const [key, bucket] of buckets) {
      if (refilled(bucket, time) >= capacity) buckets.delete(key); // idle: nothing to remember
    }
  }

  return {
    size: () => buckets.size,
    take(key) {
      const time = now();
      if (buckets.size > PRUNE_ABOVE && !buckets.has(key)) prune(time);
      let bucket = buckets.get(key);
      if (!bucket) {
        if (buckets.size >= maxKeys) return { ok: false, retryAfterMs: NEW_KEY_RETRY_MS };
        bucket = { tokens: capacity, at: time };
        buckets.set(key, bucket);
      }
      const tokens = refilled(bucket, time);
      if (tokens < 1) {
        bucket.tokens = tokens;
        bucket.at = time;
        return { ok: false, retryAfterMs: Math.ceil(((1 - tokens) / perSecond) * 1000) };
      }
      bucket.tokens = tokens - 1;
      bucket.at = time;
      return { ok: true };
    },
  };
}

// Whole seconds for a Retry-After header, at least 1.
export const retryAfterSeconds = (ms: number): number => Math.max(1, Math.ceil(ms / 1000));
