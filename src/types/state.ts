// The harness state: plain immutable data, changed only through the reducers in model/.

import type { NetworkErrorRecord } from './errors.js'
import type { ToolCall, ToolChoice } from './messages.js'

export type ToolCallRecord = { readonly ok: boolean; readonly result: unknown }

// One run: the prompt (original and reduced) and every tool result, keyed `tool(args)`.
export type RunState = {
  readonly prompt: { readonly original: string | null; readonly reduced: string | null }
  readonly toolCalls: Readonly<Record<string, ToolCallRecord>>
}

export type Exchange = { readonly prompt: string; readonly response: string }

export type ModelCallRecord = {
  readonly at: number
  readonly ms: number
  readonly connection: string
  readonly model: string | null // null when the call failed before a model answered
  readonly toolChoice: ToolChoice | null
  readonly toolCalls: readonly ToolCall[]
  readonly text: string
  readonly error: string | null
}

export type HarnessState = {
  readonly run: RunState
  readonly memory: readonly Exchange[] // oldest first
  readonly modelCalls: readonly ModelCallRecord[] // oldest first
  readonly networkErrors: readonly NetworkErrorRecord[] // oldest first
  readonly useBackup: boolean // the caller's choice: every call goes to a backup connection
}

export type Store<S> = {
  get(): S
  update(reducer: (state: S) => S): void
  subscribe(listener: () => void): () => void
}
