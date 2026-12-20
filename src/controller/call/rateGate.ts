// Before a rate-limited call: refresh the window, wait until it has room (rechecking after each wait, since
// others may fill it meanwhile), then record the call. Skipped once the backup is forced.

import type { RunEnv } from '../env.js'
import { backupForced, cooldown } from './cooldown.js'

export async function rateGate(env: RunEnv) {
  const limiter = env.rateLimiter
  if (!limiter) return
  await limiter.refresh?.(env.signal)
  for (let at = limiter.waitUntil(Date.now()); at && !backupForced(env); at = limiter.waitUntil(Date.now())) {
    await cooldown(at - Date.now(), env)
    await limiter.refresh?.(env.signal)
  }
}
