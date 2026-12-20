// The tool registry: an immutable value. Every change returns a new registry; the old one is untouched.

import type { ToolSpec } from '../../types/messages.js'
import type { FunctionalRole, FunctionalTool, Tool } from '../../types/tools.js'
import { toToolSpec } from './spec.js'

export type ToolFilter = { readonly kind?: Tool['kind'] }

export type ToolRegistry<C = unknown> = {
  // Every registered tool, enabled or not, in registration order.
  readonly tools: readonly Tool<C>[]
  register(...tools: Tool<C>[]): ToolRegistry<C>
  unregister(...names: string[]): ToolRegistry<C>
  disable(...names: string[]): ToolRegistry<C>
  enable(...names: string[]): ToolRegistry<C>
  // Only these data tools stay enabled; functional tools are kept.
  only(names: readonly string[]): ToolRegistry<C>
  // Enabled tools only.
  get(name: string): Tool<C> | undefined
  has(name: string): boolean
  list(filter?: ToolFilter): readonly Tool<C>[]
  byRole(role: FunctionalRole): FunctionalTool | undefined
  roleOf(name: string): FunctionalRole | undefined
  specs(): readonly ToolSpec[]
  examplePrompts(): readonly string[]
}

const build = <C>(tools: readonly Tool<C>[], disabled: ReadonlySet<string>): ToolRegistry<C> => {
  const enabled = tools.filter(({ name }) => !disabled.has(name))
  const index = new Map(enabled.map(tool => [tool.name, tool]))
  const without = (names: readonly string[]) => new Set([...disabled].filter(name => !names.includes(name)))
  const registry: ToolRegistry<C> = {
    tools,
    register: (...added) => {
      const names = new Set(tools.map(({ name }) => name))
      for (const { name } of added) {
        if (names.has(name)) throw new Error(`tool already registered: ${name}`)
        names.add(name)
      }
      return build([...tools, ...added], disabled)
    },
    unregister: (...names) => build(tools.filter(({ name }) => !names.includes(name)), without(names)),
    disable: (...names) => build(tools, new Set([...disabled, ...names])),
    enable: (...names) => build(tools, without(names)),
    only: names => build(tools, new Set([...disabled, ...tools.filter(t => t.kind === 'data' && !names.includes(t.name)).map(({ name }) => name)])),
    get: name => index.get(name),
    has: name => index.has(name),
    list: (filter = {}) => enabled.filter(({ kind }) => !filter.kind || kind === filter.kind),
    byRole: role => enabled.find((tool): tool is FunctionalTool => tool.kind === 'functional' && tool.role === role),
    roleOf: name => {
      const tool = index.get(name)
      return tool?.kind === 'functional' ? tool.role : undefined
    },
    specs: () => enabled.map(toToolSpec),
    examplePrompts: () => enabled.flatMap(({ examplePrompt }) => (examplePrompt ? [examplePrompt] : []))
  }
  return Object.freeze(registry)
}

export const createToolRegistry = <C = unknown>(tools: readonly Tool<C>[] = []): ToolRegistry<C> => build<C>([], new Set()).register(...tools)

export const isToolRegistry = <C>(value: ToolRegistry<C> | readonly Tool<C>[]): value is ToolRegistry<C> => !Array.isArray(value)
