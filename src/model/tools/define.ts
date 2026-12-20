// Tool constructors. A data tool names its args type; the schema the generator made from that type is looked up
// when the harness starts. A missing key is a type error; a missing schema is a MissingSchemaError at startup.

import type { ArgsSchema } from '../../types/schema.js'
import type { DataTool, FunctionalRole, FunctionalTool, ToolContext } from '../../types/tools.js'
import { requireArgs, type ArgsKey, type ArgsRegistry } from '../../schema/index.js'

// description and examplePrompt default to the args type's JSDoc (its text and @example).
export type KeyedTool<T, C> = {
  readonly name: string
  readonly description?: string
  readonly examplePrompt?: string
  run(args: T, ctx: ToolContext<C>): Promise<unknown>
}

export type SchemaTool<T, C> = KeyedTool<T, C> & { readonly description: string; readonly args: ArgsSchema<T> }

function keyedTool<T, C>(key: string, tool: KeyedTool<T, C>): DataTool<T, C> {
  const { name, run } = tool
  return {
    kind: 'data',
    name,
    run,
    get args() {
      return requireArgs(key).schema as ArgsSchema<T>
    },
    get description() {
      return tool.description ?? requireArgs(key).meta.description ?? name
    },
    get examplePrompt() {
      return tool.examplePrompt ?? requireArgs(key).meta.examplePrompt
    }
  }
}

export type DefineTool<C> = {
  <K extends ArgsKey>(key: K, tool: KeyedTool<ArgsRegistry[K], C>): DataTool<ArgsRegistry[K], C>
  <T>(tool: SchemaTool<T, C>): DataTool<T, C>
}

const define = ((keyOrTool: string | SchemaTool<unknown, unknown>, tool?: KeyedTool<unknown, unknown>) =>
  typeof keyOrTool === 'string' ? keyedTool(keyOrTool, tool!) : { kind: 'data', ...keyOrTool }) as DefineTool<unknown>

export const defineTool: DefineTool<unknown> = define

// defineTool with ctx.app typed: const { defineTool } = toolkit<AppContext>()
export const toolkit = <C>(): { defineTool: DefineTool<C> } => ({ defineTool: define as unknown as DefineTool<C> })

export const defineFunctionalTool = (role: FunctionalRole, tool: Omit<FunctionalTool, 'kind' | 'role'>): FunctionalTool => ({
  kind: 'functional',
  role,
  ...tool
})
