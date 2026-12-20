// Message builders and the context the model sees.

import type { Context, Message, ToolCall } from '../types/messages.js'
import type { Exchange } from '../types/state.js'

export const systemMessage = (content: string): Message => ({ type: 'system', data: { content } })

export const humanMessage = (content: string): Message => ({ type: 'human', data: { content } })

export const aiMessage = (content: string): Message => ({ type: 'ai', data: { content } })

export const toolMessage = ({ id, name }: ToolCall, content: string): Message => ({ type: 'tool', data: { content, tool_call_id: id, name } })

// Memory as turns: each prompt as a human message, each reply as the model's.
export const memoryMessages = (memory: readonly Exchange[]): Message[] =>
  memory.flatMap(({ prompt, response }) => [humanMessage(prompt), aiMessage(response)])

// A cleared context: the system prompt, the memory, then one message.
export const freshContext = (system: string, memory: readonly Exchange[], content: string): Context => [
  systemMessage(system),
  ...memoryMessages(memory),
  humanMessage(content)
]
