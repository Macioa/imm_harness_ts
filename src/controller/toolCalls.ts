// Tool calls, each to its tool message. Data tool results are saved under `tool(args)`, failed or not; a repeat of
// a succeeded call is refused, a repeat of a failed one runs again and replaces it.

import type { Message, ToolCall } from '../types/messages.js'
import type { HarnessState, ToolCallRecord } from '../types/state.js'
import type { ToolContext } from '../types/tools.js'
import type { ToolRegistry } from '../model/tools/registry.js'
import { saveToolCall, selectToolCall } from '../model/run.js'
import { toolMessage } from '../view/messages.js'
import type { RunEnv } from './env.js'

export type CallKind = 'functional' | 'duplicate' | 'run'

export const toCallKey = ({ name, args }: Pick<ToolCall, 'name' | 'args'>) => `${name}(${JSON.stringify(args)})`

// Args as the tool's schema parses them (declared keys, declared order), so the same call has the same key.
// Invalid args or an unknown tool stay as sent and fail when run.
export function parseArgs<C>(call: ToolCall, registry: ToolRegistry<C>): ToolCall {
  const parsed = registry.get(call.name)?.args.safeParse(call.args)
  return parsed?.success ? { ...call, args: parsed.data as Record<string, unknown> } : call
}

export function classifyCall<C>(call: ToolCall, registry: ToolRegistry<C>, state: HarnessState): CallKind {
  if (registry.roleOf(call.name)) return 'functional'
  return selectToolCall(state, toCallKey(call))?.ok ? 'duplicate' : 'run'
}

function saveRecord(call: ToolCall, record: ToolCallRecord, env: RunEnv) {
  const key = toCallKey(call)
  env.store.update(saveToolCall(key, record))
  env.events.onToolCall({ key, record })
  return JSON.stringify(record)
}

async function runDataTool<C>({ name, args }: ToolCall, env: RunEnv<C>) {
  const tool = env.registry.get(name)
  if (tool?.kind !== 'data') throw new Error(env.prompts.unknownTool(name))
  const ctx: ToolContext<C> = { signal: env.signal, reportNetworkError: env.reportNetworkError, state: env.store.get(), app: await env.toolContext(env.signal) }
  return tool.run(tool.args.parse(args), ctx)
}

// A failure's result is its message. A fatal tool error is saved, then rethrown to end the run.
async function executeCall(call: ToolCall, env: RunEnv) {
  try {
    return saveRecord(call, { ok: true, result: await runDataTool(call, env) }, env)
  } catch (error) {
    const failed = saveRecord(call, { ok: false, result: (error as Error).message }, env)
    if (env.signal.aborted || env.isFatalToolError(error)) throw error
    return failed
  }
}

// no_appropriate_tool is recorded; the second one ends the loop, so it gets the final-reply prompt.
function functionalResult(call: ToolCall, env: RunEnv) {
  switch (env.registry.roleOf(call.name)) {
    case 'finish':
      return env.prompts.finalReply
    case 'no_appropriate_tool': {
      const seen = selectToolCall(env.store.get(), toCallKey(call))
      saveRecord(call, { ok: true, result: null }, env)
      return seen ? env.prompts.finalReply : env.prompts.noAppropriateTool
    }
    default:
      // reset_context replaces the whole context; off_topic never runs.
      return ''
  }
}

async function runToolCall(call: ToolCall, env: RunEnv): Promise<Message> {
  switch (classifyCall(call, env.registry, env.store.get())) {
    case 'functional':
      return toolMessage(call, functionalResult(call, env))
    case 'duplicate':
      return toolMessage(call, env.prompts.duplicateCall(toCallKey(call)))
    case 'run':
      return toolMessage(call, await executeCall(call, env))
  }
}

// In order, so a repeat within one turn is caught as a duplicate.
export async function runToolCalls(toolCalls: readonly ToolCall[], env: RunEnv): Promise<Message[]> {
  const messages: Message[] = []
  for (const call of toolCalls) messages.push(await runToolCall(call, env))
  return messages
}
