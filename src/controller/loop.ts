// The tool loop: one model turn with every tool, its calls run, then the next step. Repeats until finish, a second
// no_appropriate_tool or the tool call limit (the last two have the final reply written in one more call).
// off_topic ends the run at once with a fixed reply.

import type { Context } from '../types/messages.js'
import { humanMessage } from '../view/messages.js'
import { selectToolCall } from '../model/run.js'
import { callModel } from './call/callModel.js'
import type { CallState } from './call/decide.js'
import { reloadContext } from './context.js'
import { applyLimit, finishedReply, pickAction } from './decide.js'
import type { RunEnv } from './env.js'
import { writeFinalReply } from './reply.js'
import { parseArgs, runToolCalls, toCallKey } from './toolCalls.js'

export type LoopState = { readonly context: Context; readonly calls: number; readonly call: CallState }

async function takeTurn({ context, call }: LoopState, env: RunEnv) {
  const request = { messages: context, tools: env.registry.specs(), toolChoice: env.settings.toolChoice }
  const { reply, call: next } = await callModel(request, env, call)
  const toolCalls = reply.toolCalls.map(sent => parseArgs(sent, env.registry))
  const roleOf = env.registry.roleOf
  const seen = toolCalls.some(c => roleOf(c.name) === 'no_appropriate_tool' && selectToolCall(env.store.get(), toCallKey(c)))
  const action = pickAction(toolCalls, roleOf, seen)
  // An off-topic turn runs none of its calls.
  const results = action === 'off_topic' ? [] : await runToolCalls(toolCalls, env)
  return { action, toolCalls, context: [...context, reply.message, ...results], call: next }
}

export async function toolLoop(state: LoopState, env: RunEnv): Promise<string> {
  env.signal.throwIfAborted()
  const turn = await takeTurn(state, env)
  const calls = state.calls + turn.toolCalls.length
  const next = { context: turn.context, calls, call: turn.call }
  switch (applyLimit(turn.action, calls, env.settings.maxToolCalls)) {
    case 'off_topic':
      return env.prompts.offTopicReply
    case 'finish':
      return finishedReply(turn.toolCalls, env.registry.roleOf, env.validateReply) ?? writeFinalReply(turn.context, env, turn.call)
    case 'reset_context':
      return toolLoop({ ...(await reloadContext(env, turn.call)), calls }, env)
    case 'no_tool_call':
      return toolLoop({ ...next, context: [...turn.context, humanMessage(env.prompts.noToolCall)] }, env)
    case 'continue':
      return toolLoop(next, env)
  }
}
