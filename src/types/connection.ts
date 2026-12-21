// Ports to the outside: a model connection and an optional rate limiter. Implement these to plug in any AI provider.

import type { ErrorKind, ReportNetworkError } from './errors.js'
import type { ModelReply, ModelRequest } from './messages.js'

export type CallOptions = { readonly signal: AbortSignal; readonly reportNetworkError: ReportNetworkError }

export type ModelConnection = {
  readonly name: string
  // Whether its calls go through the rate limiter.
  readonly rateLimited?: boolean
  call(request: ModelRequest, options: CallOptions): Promise<ModelReply>
  // How a failure is treated; defaults to classifyError (connections/errors.ts).
  classify?(error: unknown): ErrorKind
  // How its failed calls are retried; overrides the config's retry.primary / retry.backup.
  readonly retry?: RetryPolicy
}

// One retry of a failed call: which retry it is (1 for the first), why, and on which connection.
export type RetryAttempt = { readonly attempt: number; readonly kind: ErrorKind; readonly error: unknown; readonly connection: string }

// How a connection's failed calls are retried before the run moves to the next connection.
export type RetryPolicy = {
  // Retries on this connection; 0 moves straight on.
  readonly retries?: number
  // The wait before each retry, in ms: a number, or per attempt (backoff, per kind).
  readonly cooldownMs?: number | ((attempt: RetryAttempt) => number)
  // The kinds retried; default timeout, unavailable and rate_limited.
  readonly on?: readonly ErrorKind[]
}

export type ResolvedRetryPolicy = {
  readonly retries: number
  readonly cooldownMs: (attempt: RetryAttempt) => number
  readonly on: ReadonlySet<ErrorKind>
}

// A shared rate window. Before each call of a rate-limited connection the harness refreshes it, waits until
// waitUntil(now) is 0, then records the call. While locked, timed-out calls are not retried.
export type RateLimiter = {
  refresh?(signal: AbortSignal): Promise<void>
  // Epoch ms the next call may go at, or 0 if it may go now.
  waitUntil(now: number): number
  record?(now: number): void
  isLocked?(now: number): boolean
  lock?(now: number): void
}
