import type { Pool, PoolBrief } from "./pool";
import type { BriefStore } from "./store";

// The pool of briefs a draw takes from: the curated briefs of the file plus the fresh ones Mistral wrote (kept in the store).
// The first draw asks for fresh briefs once; a failure is tried again only after a pause. Without `fetchFresh` it is the curated pool.
export type PoolSource = { current(): Promise<{ briefs: PoolBrief[]; constraints: string[] }> };

export function createPoolSource(options: {
  pool: Pool;
  store: BriefStore;
  fetchFresh?: () => Promise<PoolBrief[]>;
  now?: () => number;
  pauseMs?: number;
}): PoolSource {
  const { pool, store, fetchFresh } = options;
  const now = options.now ?? Date.now;
  const pauseMs = options.pauseMs ?? 60_000;
  let inFlight: Promise<void> | undefined;
  let failedAt: number | undefined;

  const all = () => ({ briefs: [...pool.briefs, ...store.freshBriefs()], constraints: pool.constraints });

  return {
    async current() {
      if (fetchFresh && store.freshBriefs().length === 0) {
        if (!inFlight && (failedAt === undefined || now() - failedAt >= pauseMs)) {
          inFlight = fetchFresh()
            .then((fresh) => {
              if (fresh.length > 0) store.saveFresh(fresh);
              else failedAt = now();
            })
            .catch(() => {
              failedAt = now();
            })
            .finally(() => {
              inFlight = undefined;
            });
        }
        await inFlight;
      }
      return all();
    },
  };
}
