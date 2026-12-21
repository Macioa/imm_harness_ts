// Model errors and their classification.

import type { ErrorKind } from '../types/errors.js'

export class ModelError extends Error {
  override name = 'ModelError'
  readonly status: number | undefined
  constructor(
    readonly kind: ErrorKind,
    message: string,
    options: { cause?: unknown; status?: number } = {}
  ) {
    super(message, { cause: options.cause })
    this.status = options.status
  }
}

export const isModelError = (error: unknown, kind?: ErrorKind): error is ModelError =>
  error instanceof ModelError && (!kind || error.kind === kind)

// The default classification: a ModelError's kind; a DOMException TimeoutError is a timeout; anything else is fatal.
export function classifyError(error: unknown): ErrorKind {
  if (error instanceof ModelError) return error.kind
  if ((error as { name?: string } | null)?.name === 'TimeoutError') return 'timeout'
  return 'fatal'
}

export const RETRYABLE: ReadonlySet<ErrorKind> = new Set(['timeout', 'unavailable', 'rate_limited'])

// The kind each failed call was classified as, keyed by the error itself, so a connection's own error classes reach
// the caller unchanged.
const kinds = new WeakMap<object, ErrorKind>()

export const markKind = (error: unknown, kind: ErrorKind) => {
  if (typeof error === 'object' && error !== null) kinds.set(error, kind)
}

// A failed call's kind: as its connection classified it, else classifyError.
export const kindOf = (error: unknown): ErrorKind =>
  (typeof error === 'object' && error !== null && kinds.get(error)) || classifyError(error)
