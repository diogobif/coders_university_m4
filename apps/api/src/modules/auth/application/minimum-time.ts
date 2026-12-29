import { setTimeout as wait } from "node:timers/promises";

/** Much longer than the work it hides, also when Supabase is not on the same machine. */
export const MINIMUM_MS = 500;

/** Starts counting now. Await the result to continue only when the minimum time has passed. */
export function minimumTime(minimumMs = MINIMUM_MS): () => Promise<void> {
  const end = performance.now() + minimumMs;
  return async () => {
    const rest = Math.ceil(end - performance.now());
    if (rest > 0) {
      await wait(rest);
    }
  };
}
