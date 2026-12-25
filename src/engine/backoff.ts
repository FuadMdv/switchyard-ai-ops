import type { Random } from "@/lib/random";

const FIRST_DELAY_MS = 2_000;
const LONGEST_DELAY_MS = 5 * 60_000;

/**
 * Doubles with every attempt. Half of the delay is random, so runs that failed together do not come back together.
 * `retryAfterMs` is what the other side asked for, and is never undercut.
 */
export function retryDelay(attempt: number, random: Random, retryAfterMs = 0) {
  const full = Math.min(LONGEST_DELAY_MS, FIRST_DELAY_MS * 2 ** (attempt - 1));
  return Math.max(retryAfterMs, Math.round(full / 2 + (random() * full) / 2));
}
