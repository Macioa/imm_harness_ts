// How a failed model call is treated.
//   timeout      retried, then the run moves to the next connection
//   unavailable  overloaded provider: waited out, retried, then the next connection
//   rate_limited the provider refused this call for now (not the shared window): waited out, retried, then the
//                next connection
//   usage_limit  the run fails; the rate limiter is locked
//   fatal        the run fails
// Which kinds are retried, and how long each waits, is the connection's RetryPolicy.
export type ErrorKind = 'timeout' | 'unavailable' | 'rate_limited' | 'usage_limit' | 'fatal'

export type NetworkErrorKind = 'timeout' | 'http' | 'network' | 'parse'

// A failed external request, as kept in the network error log.
export type NetworkErrorRecord = {
  readonly at: number
  readonly source: string
  readonly kind: NetworkErrorKind
  readonly message: string
  readonly status: number | null
  readonly elapsedMs: number | null
  readonly details: Readonly<Record<string, unknown>>
}

export type NetworkErrorReport = Pick<NetworkErrorRecord, 'source' | 'kind' | 'message'> &
  Partial<Pick<NetworkErrorRecord, 'status' | 'elapsedMs' | 'details'>>

export type ReportNetworkError = (report: NetworkErrorReport) => void
