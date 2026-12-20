// Tools: functional tools steer the loop, data tools run and return a result.

import type { z } from 'zod'
import type { ReportNetworkError } from './errors.js'
import type { HarnessState } from './state.js'

//   finish               ends the loop; its `reply` arg is the final reply
//   no_appropriate_tool  first call is recorded and the loop goes on; a second ends it
//   off_topic            ends the run at once with a fixed reply
//   reset_context        clears the context; the model picks which state to load back
export type FunctionalRole = 'finish' | 'no_appropriate_tool' | 'off_topic' | 'reset_context'

// What a data tool gets besides its args. app: whatever the harness's toolContext returns.
export type ToolContext<C = unknown> = {
  readonly signal: AbortSignal
  readonly reportNetworkError: ReportNetworkError
  readonly state: HarnessState
  readonly app: C
}

type ToolBase<A extends z.ZodObject> = {
  readonly name: string
  readonly description: string
  readonly args: A
  // A question the tool answers, e.g. for a greeting.
  readonly examplePrompt?: string
}

export type FunctionalTool = ToolBase<z.ZodObject> & { readonly kind: 'functional'; readonly role: FunctionalRole }

export type DataTool<A extends z.ZodObject = z.ZodObject, C = unknown> = ToolBase<A> & {
  readonly kind: 'data'
  run(args: z.infer<A>, ctx: ToolContext<C>): Promise<unknown>
}

export type Tool<C = unknown> = FunctionalTool | DataTool<z.ZodObject, C>
