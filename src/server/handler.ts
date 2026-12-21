// createChatHandler: POST { messages, tools?, toolChoice?, provider? } -> ModelReply. A web-standard
// (Request) => Promise<Response>, so it runs on any Fetch-API host. API keys stay on the server.

import type { ChatError, ChatHandlerConfig, ChatRequestBody, ServerAdapter } from './types.js'
import { errorResponse, providerStatus, STATUS, timedOut } from './responses.js'

const DEFAULT_TIMEOUT_MS = 20_000
const DEFAULT_PASS_THROUGH = [STATUS.usageLimit, STATUS.unavailable]

export function selectAdapter<K extends string>(adapters: Readonly<Record<K, ServerAdapter>>, name: string): ServerAdapter {
  if (!Object.hasOwn(adapters, name)) throw new Error(`unknown provider: ${name}`)
  return adapters[name as K]
}

const defaultFormat = ({ message, source, status, timeout }: ChatError) => errorResponse(message, source, status, timeout)

export function createChatHandler<K extends string>(config: ChatHandlerConfig<K>): (req: Request) => Promise<Response> {
  const { adapters, defaultAdapter, timeoutMs = DEFAULT_TIMEOUT_MS, passThrough = DEFAULT_PASS_THROUGH, source = 'server' } = config
  const admitErrorStatus = config.admitErrorStatus ?? (() => STATUS.error)
  const select = config.select ?? ((body: ChatRequestBody) => body.provider)
  const format = config.formatError ?? defaultFormat
  const fail = (message: string, from: string, status: number, timeout = false) => format({ message, source: from, status, timeout })

  async function read(req: Request) {
    const body = (await req.json()) as ChatRequestBody
    if (!Array.isArray(body?.messages)) throw new Error('messages must be an array')
    return { body, adapter: selectAdapter(adapters, select(body, req) ?? defaultAdapter) }
  }

  async function admit(req: Request, adapter: ServerAdapter, signal: AbortSignal) {
    try {
      return (await config.admit?.(req, adapter, signal)) ?? undefined
    } catch (error) {
      const status = timedOut(signal) ? STATUS.timeout : admitErrorStatus(error)
      return fail((error as Error).message, source, status, timedOut(signal))
    }
  }

  return async req => {
    const read_ = await read(req).catch((error: Error) => error)
    if (read_ instanceof Error) return fail(read_.message, source, STATUS.error)
    const { body, adapter } = read_
    const missing = adapter.unavailable?.()
    if (missing) return fail(missing, source, STATUS.error)
    const signal = AbortSignal.any([req.signal, AbortSignal.timeout(timeoutMs)])
    const refused = await admit(req, adapter, signal)
    if (refused) return refused
    const { provider: _, ...request } = body
    let prepared: unknown
    try {
      prepared = adapter.prepare?.(request)
    } catch (error) {
      return fail((error as Error).message, source, STATUS.error)
    }
    try {
      const reply = await adapter.invoke(request, signal, prepared)
      config.onReply?.(reply, adapter)
      return Response.json(reply)
    } catch (error) {
      const status = providerStatus(adapter.status(error), signal, passThrough)
      return fail((error as Error).message, adapter.name, status, timedOut(signal))
    }
  }
}
