import { z } from 'zod'
import { defineTool, ModelError, type ModelConnection, type ModelReply, type ModelRequest, type ToolCall } from '../src/index.js'

export type Step = ModelReply | Error | ((request: ModelRequest) => ModelReply | Error)

let ids = 0
export const call = (name: string, args: Record<string, unknown> = {}): ToolCall => ({ id: `c${++ids}`, name, args })

export const reply = (toolCalls: ToolCall[] = [], text = ''): ModelReply => ({
  message: { type: 'ai', data: { content: text, tool_calls: toolCalls } },
  text,
  toolCalls,
  model: 'fake'
})

export const finish = (text: string) => reply([call('finish_and_reply', { reply: text })])

// A connection that answers from a script; every request is kept.
export function fakeConnection(name: string, steps: Step[], extra: Partial<ModelConnection> = {}) {
  const requests: ModelRequest[] = []
  const connection: ModelConnection = {
    name,
    ...extra,
    async call(request) {
      requests.push(request)
      const step = steps.shift()
      if (!step) throw new Error(`${name}: no scripted reply`)
      const out = typeof step === 'function' ? step(request) : step
      if (out instanceof Error) throw out
      return out
    }
  }
  return { connection, requests }
}

export const timeout = () => new ModelError('timeout', 'timed out')
export const unavailable = () => new ModelError('unavailable', 'overloaded')
export const usageLimit = () => new ModelError('usage_limit', 'usage limit')

export const echo = defineTool({
  name: 'echo',
  description: 'echoes',
  args: z.object({ text: z.string() }),
  run: async ({ text }) => text.toUpperCase()
})

export class DataAccessError extends Error {}

export const flaky = (failures: Error[]) =>
  defineTool({
    name: 'flaky',
    description: 'fails first',
    args: z.object({}),
    run: async () => {
      const failure = failures.shift()
      if (failure) throw failure
      return 'ok'
    }
  })
