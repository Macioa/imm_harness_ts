// A connection to an HTTP endpoint that takes a ModelRequest and answers a ModelReply, such as
// imm_harness_ts/server's createChatHandler. Failures become ModelErrors and are reported as network errors.

import type { CallOptions, ModelConnection } from '../types/connection.js'
import type { ErrorKind } from '../types/errors.js'
import type { ModelReply, ModelRequest } from '../types/messages.js'
import { ModelError } from './errors.js'

// An error the endpoint answered itself. source: the provider for the model call, else the server's own work.
export type TaggedError = { readonly error?: string; readonly source?: string; readonly timeout?: boolean }

export type FailedResponse = { readonly status: number; readonly body: TaggedError; readonly text: string; readonly elapsedMs: number; readonly rateLimited: boolean }

export type HttpConnectionOptions = {
  readonly name: string
  readonly url: string
  readonly rateLimited?: boolean
  readonly headers?: () => HeadersInit | Promise<HeadersInit>
  // Merged into each request body, e.g. { provider: 'primary' }.
  readonly body?: Readonly<Record<string, unknown>>
  readonly fetch?: typeof fetch
  // Runs before the default; return undefined to fall through to it.
  readonly classifyResponse?: (response: FailedResponse) => ErrorKind | undefined
  readonly parse?: (json: unknown) => ModelReply
  readonly maxDetail?: number
}

const USAGE_LIMIT = 429
const UNAVAILABLE = 503
const GATEWAY_TIMEOUT = 504
const TIMED_OUT = /TimeoutError|timed out/i

export function defaultResponseKind({ status, body, text, rateLimited }: FailedResponse): ErrorKind {
  if (status === USAGE_LIMIT) return rateLimited ? 'usage_limit' : 'rate_limited'
  if (status === UNAVAILABLE) return 'unavailable'
  const timeout = body.source ? body.timeout : status === GATEWAY_TIMEOUT || TIMED_OUT.test(text)
  return timeout ? 'timeout' : 'fatal'
}

const parseJson = (text: string): TaggedError => {
  try {
    const value = JSON.parse(text)
    return value && typeof value === 'object' ? value : {}
  } catch {
    return {}
  }
}

export function httpConnection(options: HttpConnectionOptions): ModelConnection {
  const { name, url, rateLimited = false, body = {}, maxDetail = 500 } = options
  const doFetch = options.fetch ?? globalThis.fetch.bind(globalThis)
  const parse = options.parse ?? ((json: unknown) => json as ModelReply)
  const classify = (response: FailedResponse) => options.classifyResponse?.(response) ?? defaultResponseKind(response)

  async function send(request: ModelRequest, { signal, reportNetworkError }: CallOptions, startedAt: number) {
    try {
      const headers = { 'Content-Type': 'application/json', ...Object.fromEntries(new Headers(await options.headers?.()).entries()) }
      return await doFetch(url, { method: 'POST', headers, body: JSON.stringify({ ...request, ...body }), signal })
    } catch (error) {
      if (signal.aborted) throw error
      const message = (error as Error).message
      reportNetworkError({ source: name, kind: 'network', message, elapsedMs: Date.now() - startedAt })
      throw new ModelError('fatal', message, { cause: error })
    }
  }

  return {
    name,
    rateLimited,
    async call(request, callOptions) {
      const startedAt = Date.now()
      const res = await send(request, callOptions, startedAt)
      const text = await res.text()
      const elapsedMs = Date.now() - startedAt
      if (res.ok) {
        try {
          return parse(JSON.parse(text))
        } catch (error) {
          callOptions.reportNetworkError({ source: name, kind: 'parse', message: (error as Error).message, status: res.status, elapsedMs })
          throw new ModelError('fatal', (error as Error).message, { cause: error, status: res.status })
        }
      }
      const tagged = parseJson(text)
      const kind = classify({ status: res.status, body: tagged, text, elapsedMs, rateLimited })
      const message = tagged.error ?? `${name} answered ${res.status}`
      const details = tagged.source ? { source: tagged.source } : { response: text.slice(0, maxDetail) }
      callOptions.reportNetworkError({ source: name, kind: kind === 'timeout' ? 'timeout' : 'http', message, status: res.status, elapsedMs, details })
      throw new ModelError(kind, message, { status: res.status })
    }
  }
}
