// Pure decisions of the tool loop.

import type { ToolCall } from '../types/messages.js'
import type { FunctionalRole } from '../types/tools.js'

export type LoopAction = 'off_topic' | 'finish' | 'reset_context' | 'no_tool_call' | 'continue'

export type RoleOf = (name: string) => FunctionalRole | undefined

// no_appropriate_tool called before (seenBefore) or twice in this turn.
export function secondNoAppropriateTool(toolCalls: readonly ToolCall[], roleOf: RoleOf, seenBefore: boolean) {
  const calls = toolCalls.filter(({ name }) => roleOf(name) === 'no_appropriate_tool').length
  return calls > 0 && calls + Number(seenBefore) >= 2
}

// off_topic wins over everything; finish (or a second no_appropriate_tool) wins over reset_context.
export function pickAction(toolCalls: readonly ToolCall[], roleOf: RoleOf, noAppropriateSeen: boolean): LoopAction {
  if (!toolCalls.length) return 'no_tool_call'
  const roles = toolCalls.map(({ name }) => roleOf(name))
  if (roles.includes('off_topic')) return 'off_topic'
  if (roles.includes('finish') || secondNoAppropriateTool(toolCalls, roleOf, noAppropriateSeen)) return 'finish'
  if (roles.includes('reset_context')) return 'reset_context'
  return 'continue'
}

// At the limit the loop finishes; an off-topic turn stays off-topic.
export const applyLimit = (action: LoopAction, calls: number, limit: number): LoopAction =>
  calls >= limit && action !== 'off_topic' ? 'finish' : action

// finish's reply, if it can stand as the final reply: it validates, and its turn fetched no data (a reply
// written alongside data calls was written before their results).
export function finishedReply(toolCalls: readonly ToolCall[], roleOf: RoleOf, validate: (text: unknown) => string | null): string | null {
  const finish = toolCalls.find(({ name }) => roleOf(name) === 'finish')
  const fetchedData = toolCalls.some(({ name }) => !roleOf(name))
  return finish && !fetchedData ? validate(finish.args.reply) : null
}
