// The built-in functional tools, built from the prompts and the caller's options.

import { fromZod, z } from '../../schema/zod.js'
import type { BuiltinOption, Prompts } from '../../types/config.js'
import type { FunctionalRole, FunctionalTool } from '../../types/tools.js'
import { defineFunctionalTool } from './define.js'

export const BUILTIN_NAMES: Readonly<Record<FunctionalRole, string>> = {
  finish: 'finish_and_reply',
  no_appropriate_tool: 'no_appropriate_tool',
  off_topic: 'off_topic_question',
  reset_context: 'reset_context'
}

export const BUILTIN_ENABLED: Readonly<Record<FunctionalRole, boolean>> = {
  finish: true,
  no_appropriate_tool: true,
  off_topic: true,
  reset_context: false
}

const ROLES = Object.keys(BUILTIN_NAMES) as FunctionalRole[]

const argsOf = (role: FunctionalRole, prompts: Prompts) =>
  fromZod<Record<string, unknown>>(role === 'finish' ? z.object({ reply: z.string().describe(prompts.args.reply) }) : z.object({}))

const resolve = (option: BuiltinOption | undefined, role: FunctionalRole) =>
  typeof option === 'object' ? { enabled: option.enabled ?? true, ...option } : { enabled: option ?? BUILTIN_ENABLED[role] }

export function builtinTools(prompts: Prompts, options: Partial<Record<FunctionalRole, BuiltinOption>> = {}): FunctionalTool[] {
  return ROLES.flatMap(role => {
    const { enabled, name, description } = resolve(options[role], role) as { enabled: boolean; name?: string; description?: string }
    if (!enabled) return []
    return [defineFunctionalTool(role, { name: name ?? BUILTIN_NAMES[role], description: description ?? prompts.tools[role], args: argsOf(role, prompts) })]
  })
}
