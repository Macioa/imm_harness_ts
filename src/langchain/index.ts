// A ServerAdapter over any LangChain chat model. The only module that loads @langchain/core.

import type { BaseChatModel } from '@langchain/core/language_models/chat_models'
import { mapStoredMessagesToChatMessages, type AIMessageChunk, type StoredMessage } from '@langchain/core/messages'
import type { ModelReply, ModelRequest, ToolCall } from '../types/messages.js'
import type { ServerAdapter } from '../server/types.js'

export type LangchainAdapterOptions = {
  readonly name: string
  readonly model: string
  // Built per call, so a missing key fails the call rather than the module load.
  readonly create: () => BaseChatModel
  readonly rateLimited?: boolean
  readonly unavailable?: () => string | undefined
  // Default: the error's `status` or `statusCode`.
  readonly status?: (error: unknown) => number | undefined
}

const defaultStatus = (error: unknown) => {
  const { status, statusCode } = (error ?? {}) as { status?: number; statusCode?: number }
  return status ?? statusCode
}

const toToolCall = ({ id, name, args }: NonNullable<AIMessageChunk['tool_calls']>[number]): ToolCall => ({ id: id ?? '', name, args })

export const toReply = (message: AIMessageChunk, fallbackModel: string): ModelReply => ({
  message: message.toDict() as unknown as ModelReply['message'],
  text: message.text,
  toolCalls: (message.tool_calls ?? []).map(toToolCall),
  model: (message.response_metadata?.model_name as string | undefined) ?? fallbackModel,
  usage: message.usage_metadata ? { input: message.usage_metadata.input_tokens, output: message.usage_metadata.output_tokens } : undefined
})

function bind(model: BaseChatModel, { tools, toolChoice }: ModelRequest) {
  if (!tools?.length) return model
  if (!model.bindTools) throw new Error('this model does not support tools')
  return model.bindTools([...tools], toolChoice ? { tool_choice: toolChoice } : {})
}

export function langchainAdapter(options: LangchainAdapterOptions): ServerAdapter {
  // The model with its tools bound and the messages in LangChain's classes: a bad tool or message throws here.
  const prepare = (request: ModelRequest) => ({
    model: bind(options.create(), request),
    messages: mapStoredMessagesToChatMessages(request.messages as unknown as StoredMessage[])
  })
  type Prepared = ReturnType<typeof prepare>
  return {
    name: options.name,
    model: options.model,
    rateLimited: options.rateLimited ?? false,
    unavailable: options.unavailable,
    status: options.status ?? defaultStatus,
    prepare,
    async invoke(request, signal, prepared) {
      const { model, messages } = (prepared as Prepared | undefined) ?? prepare(request)
      const message = (await model.invoke(messages, { signal })) as AIMessageChunk
      return toReply(message, options.model)
    }
  }
}

// The env key check most adapters want: a message naming each missing variable.
export const requireEnv = (...keys: string[]) => () => {
  const missing = keys.filter(key => !process.env[key])
  return missing.length ? `${missing.join(', ')} not set` : undefined
}
