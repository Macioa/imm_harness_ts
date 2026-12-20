// Bounded logs: every model call and every failed external request, oldest first.

import type { NetworkErrorRecord, NetworkErrorReport } from '../types/errors.js'
import type { ModelReply, ToolChoice } from '../types/messages.js'
import type { HarnessState, ModelCallRecord } from '../types/state.js'
import { appendBounded, type Reducer } from './reducer.js'

export type ModelCallOutcome = { readonly reply: ModelReply } | { readonly error: unknown }

export type ModelCallStart = { readonly connection: string; readonly toolChoice?: ToolChoice; readonly startedAt: number }

const errorMessage = (error: unknown) => (error instanceof Error ? error.message : String(error))

export const toModelCallRecord = ({ connection, toolChoice, startedAt }: ModelCallStart, outcome: ModelCallOutcome, now: number): ModelCallRecord => {
  const reply = 'reply' in outcome ? outcome.reply : null
  return {
    at: startedAt,
    ms: now - startedAt,
    connection,
    model: reply?.model ?? null,
    toolChoice: toolChoice ?? null,
    toolCalls: reply?.toolCalls ?? [],
    text: reply?.text ?? '',
    error: 'error' in outcome ? errorMessage(outcome.error) : null
  }
}

export const toNetworkErrorRecord = ({ status = null, elapsedMs = null, details = {}, ...report }: NetworkErrorReport, at: number): NetworkErrorRecord => ({
  ...report,
  status,
  elapsedMs,
  details,
  at
})

export const recordModelCall = (record: ModelCallRecord, limit: number): Reducer<HarnessState> => state => ({
  ...state,
  modelCalls: appendBounded(state.modelCalls, record, limit)
})

export const recordNetworkError = (record: NetworkErrorRecord, limit: number): Reducer<HarnessState> => state => ({
  ...state,
  networkErrors: appendBounded(state.networkErrors, record, limit)
})
