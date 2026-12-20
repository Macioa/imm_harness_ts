// A wait with the cooldown notice on. Choosing the backup (store.useBackup) ends it at once.

import type { RunEnv } from '../env.js'
import { sleep } from './sleep.js'

export const backupForced = ({ store, connections }: RunEnv) => store.get().useBackup && connections.length > 1

export async function cooldown(ms: number, env: RunEnv) {
  env.events.onCooldown(true)
  const skip = new AbortController()
  const unsubscribe = env.store.subscribe(() => {
    if (backupForced(env)) skip.abort()
  })
  try {
    if (!backupForced(env)) await sleep(ms, AbortSignal.any([env.signal, skip.signal]))
  } catch (error) {
    if (!skip.signal.aborted) throw error
  } finally {
    unsubscribe()
  }
}
