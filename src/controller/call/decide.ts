// Pure decisions of the call pipeline.

import type { ErrorKind } from '../../types/errors.js'
import { RETRYABLE } from '../../connections/errors.js'

// Which connection a run is on. connection: the run's own index (it only moves forward, on fallback).
export type CallState = { readonly connection: number }

export const INITIAL_CALL_STATE: CallState = { connection: 0 }

// The caller's backup choice wins over the primary.
export const activeConnection = (state: CallState, forced: boolean): number => (forced && state.connection === 0 ? 1 : state.connection)

export type FailureStep = 'throw' | 'retry' | 'fallback'

export type FailureFacts = {
  readonly kind: ErrorKind
  readonly retriesLeft: number
  readonly hasNext: boolean
  readonly aborted: boolean
  readonly locked: boolean
  // Whether the connection's policy retries this kind; default RETRYABLE.has(kind).
  readonly retryable?: boolean
}

// A retryable failure goes again while it has retries, then moves to the next connection. Nothing is retried once
// the run is stopped or the rate window is locked.
export function failureStep({ kind, retriesLeft, hasNext, aborted, locked, retryable = RETRYABLE.has(kind) }: FailureFacts): FailureStep {
  if (aborted || locked || !retryable) return 'throw'
  if (retriesLeft > 0) return 'retry'
  return hasNext ? 'fallback' : 'throw'
}
