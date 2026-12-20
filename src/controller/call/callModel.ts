// Every model call goes through here: rate gate, call, log, then retry, wait or fallback on failure.
// Returns the reply and the call state, which the caller threads into its next call.

import type { ModelReply, ModelRequest } from '../../types/messages.js'
import { classifyError, ModelError } from '../../connections/errors.js'
import { recordModelCall, toModelCallRecord, type ModelCallOutcome, type ModelCallStart } from '../../model/logs.js'
import type { RunEnv } from '../env.js'
import { backupForced, cooldown } from './cooldown.js'
import { activeConnection, failureStep, type CallState } from './decide.js'
import { rateGate } from './rateGate.js'

export type CallResult = { readonly reply: ModelReply; readonly call: CallState }

function log(env: RunEnv, start: ModelCallStart, outcome: ModelCallOutcome) {
  const record = toModelCallRecord(start, outcome, Date.now())
  env.store.update(recordModelCall(record, env.settings.modelCallLog))
  env.events.onModelCall(record)
}

// A failure classified as anything but fatal leaves as a ModelError, so failure handling can tell its kind.
const normalized = (error: unknown, kind: ModelError['kind']) =>
  kind === 'fatal' || error instanceof ModelError ? error : new ModelError(kind, (error as Error)?.message ?? String(error), { cause: error })

export async function callModel(request: ModelRequest, env: RunEnv, state: CallState, retriesLeft = env.settings.retries): Promise<CallResult> {
  if (env.connections[activeConnection(state, backupForced(env))]?.rateLimited) await rateGate(env)
  const index = activeConnection(state, backupForced(env))
  const connection = env.connections[index]
  if (!connection) throw new Error(`no connection at ${index}`)
  if (connection.rateLimited) env.rateLimiter?.record?.(Date.now())
  const start: ModelCallStart = { connection: connection.name, toolChoice: request.toolChoice, startedAt: Date.now() }
  try {
    const reply = await connection.call(request, { signal: env.signal, reportNetworkError: env.reportNetworkError })
    log(env, start, { reply })
    env.events.onCooldown(false)
    return { reply, call: { connection: index } }
  } catch (error) {
    // A stopped call isn't logged.
    if (env.signal.aborted) throw error
    log(env, start, { error })
    const kind = (connection.classify ?? classifyError)(error)
    const next = env.connections[index + 1]
    const locked = Boolean(connection.rateLimited && env.rateLimiter?.isLocked?.(Date.now()))
    switch (failureStep({ kind, retriesLeft, hasNext: Boolean(next), aborted: env.signal.aborted, locked })) {
      case 'throw':
        throw normalized(error, kind)
      case 'retry':
        if (kind === 'unavailable') await cooldown(env.settings.unavailableWaitMs, env)
        return callModel(request, env, { connection: index }, retriesLeft - 1)
      case 'fallback':
        env.events.onCooldown(false)
        env.events.onFallback({ from: connection.name, to: next!.name })
        return callModel(request, env, { connection: index + 1 }, env.settings.backupRetries)
    }
  }
}
