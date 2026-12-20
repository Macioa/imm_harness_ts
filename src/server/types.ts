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

// The request body: a ModelRequest plus the adapter to use.
export type ChatRequestBody = ModelRequest & { readonly provider?: string }

export type ChatHandlerConfig = {
  readonly adapters: Readonly<Record<string, ServerAdapter>>
  readonly defaultAdapter: string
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
