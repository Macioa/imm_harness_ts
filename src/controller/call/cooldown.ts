// A wait with the cooldown notice on. skippable: choosing the backup (store.useBackup) ends it at once; only a wait on
// the primary is, since a wait on a backup is already the backup's.

import type { RunEnv } from '../env.js'
import { sleep } from './sleep.js'

export const backupForced = ({ store, connections }: RunEnv) => store.get().useBackup && connections.length > 1

export async function cooldown(ms: number, env: RunEnv, skippable = true) {
  env.events.onCooldown(true)
  const skip = new AbortController()
  const unsubscribe = env.store.subscribe(() => {
    if (skippable && backupForced(env)) skip.abort()
  })
  try {
    if (!(skippable && backupForced(env))) await sleep(ms, AbortSignal.any([env.signal, skip.signal]))
  } catch (error) {
    if (!skip.signal.aborted) throw error
  } finally {
    unsubscribe()
  }
}
