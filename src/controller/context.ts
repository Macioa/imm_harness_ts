// reset_context: drop the context and start a new one with the memory and the state keys the model picks through
// a forced select_keys call.

import { fromZod, z } from '../schema/zod.js'
import type { Context, ToolCall } from '../types/messages.js'
import { runKeys, runValues } from '../model/run.js'
import { toToolSpec } from '../model/tools/spec.js'
import { freshContext } from '../view/messages.js'
import { callModel } from './call/callModel.js'
import type { CallState } from './call/decide.js'
import type { RunEnv } from './env.js'

const SELECT_KEYS = 'select_keys'

const selectTool = (keys: readonly string[], env: RunEnv) =>
  toToolSpec({
    name: SELECT_KEYS,
    description: env.prompts.tools.select_keys,
    args: fromZod(z.object({ keys: z.array(z.enum(keys as [string, ...string[]])).describe(env.prompts.args.keys) }))
  })

const readKeys = (call: ToolCall | undefined): string[] => (Array.isArray(call?.args.keys) ? call.args.keys.filter(key => typeof key === 'string') : [])

export async function reloadContext(env: RunEnv, call: CallState): Promise<{ context: Context; call: CallState }> {
  const keys = runKeys(env.store.get().run)
  const request = { messages: freshContext(env.prompts.system, [], env.prompts.selectKeys(keys)), tools: [selectTool(keys, env)], toolChoice: 'any' as const }
  const { reply, call: next } = await callModel(request, env, call)
  const { run, memory } = env.store.get()
  return { context: freshContext(env.prompts.system, memory, JSON.stringify(runValues(run, readKeys(reply.toolCalls[0])))), call: next }
}
