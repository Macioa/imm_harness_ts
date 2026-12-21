import type { ModelReply, ModelRequest } from '../types/messages.js'

// One provider as the server sees it. invoke makes the call; status reads the HTTP status off its errors.
export type ServerAdapter = {
  readonly name: string
  readonly model: string
  // Whether admission should count the call in a rate window.
  readonly rateLimited?: boolean
  // A message if the adapter can't run (e.g. a missing API key); checked before admission.
  readonly unavailable?: () => string | undefined
  // The work before the provider is reached (binding tools, converting messages), done after admission. A
  // failure here is the server's own (tagged with the handler's source), not the provider's.
  prepare?(request: ModelRequest): unknown
  // prepared: what prepare returned, if the adapter has one.
  invoke(request: ModelRequest, signal: AbortSignal, prepared?: unknown): Promise<ModelReply>
  status(error: unknown): number | undefined
}

// The request body: a ModelRequest plus the adapter to use (read by the default select).
export type ChatRequestBody = ModelRequest & { readonly provider?: string }

// A failed call as the handler reports it; formatError turns it into the response.
export type ChatError = { readonly message: string; readonly source: string; readonly status: number; readonly timeout: boolean }

export type ChatHandlerConfig<K extends string = string> = {
  readonly adapters: Readonly<Record<K, ServerAdapter>>
  readonly defaultAdapter: NoInfer<K>
  // Which adapter a request uses; default body.provider. Undefined falls back to defaultAdapter.
  readonly select?: (body: ChatRequestBody, req: Request) => string | undefined
  // The error response; default JSON { error, source, timeout } with the status (errorResponse).
  readonly formatError?: (error: ChatError) => Response
  readonly timeoutMs?: number
  // Return a Response to refuse the call; throw for a failed admission.
  readonly admit?: (req: Request, adapter: ServerAdapter, signal: AbortSignal) => Promise<Response | undefined | void>
  // Status for an admission that threw; default 500.
  readonly admitErrorStatus?: (error: unknown) => number
  // Provider statuses passed to the caller as is; default [429, 503].
  readonly passThrough?: readonly number[]
  readonly onReply?: (reply: ModelReply, adapter: ServerAdapter) => void
  // The name errors from the handler's own work are tagged with; default 'server'.
  readonly source?: string
}
