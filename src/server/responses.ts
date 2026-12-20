// Error responses, tagged { error, source, timeout } so the client can tell them from its host's own.

export const STATUS = { error: 500, timeout: 504, unauthorized: 401, usageLimit: 429, unavailable: 503 } as const

export const errorResponse = (error: string, source: string, status: number, timeout = false) =>
  Response.json({ error, source, timeout }, { status })

export const timedOut = (signal: AbortSignal) => (signal.reason as { name?: string } | undefined)?.name === 'TimeoutError'

// A timed-out call is a 504; a passed-through provider status stays; anything else is a 500.
export function providerStatus(status: number | undefined, signal: AbortSignal, passThrough: readonly number[]) {
  if (timedOut(signal)) return STATUS.timeout
  return status && passThrough.includes(status) ? status : STATUS.error
}
