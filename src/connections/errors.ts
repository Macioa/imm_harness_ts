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

export const RETRYABLE: ReadonlySet<ErrorKind> = new Set(['timeout', 'unavailable'])
