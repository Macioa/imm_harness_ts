// Everything a harness can be configured with. Only `connections` is required.

import type { ModelConnection, RateLimiter, RetryPolicy } from './connection.js'
import type { AnyJudge } from './judge.js'
import type { HarnessEvents } from './events.js'
import type { ToolChoice } from './messages.js'
import type { HarnessState, Store } from './state.js'
import type { FunctionalRole, Tool } from './tools.js'
import type { ToolRegistry } from '../model/tools/registry.js'

// Every text the harness sends the model or returns as a reply.
export type Prompts = {
  readonly system: string
  // Sent after finish (and the second no_appropriate_tool) and when a final reply is asked for again.
  readonly finalReply: string
  readonly noToolCall: string
  readonly noAppropriateTool: string
  // The error a run fails with when no usable final reply could be written.
  readonly noUsableReply: string
  readonly offTopicReply: string
  readonly duplicateCall: (key: string) => string
  readonly unknownTool: (name: string) => string
  readonly selectKeys: (keys: readonly string[]) => string
  readonly reduce: (prompt: string) => string
  readonly tools: Readonly<Record<FunctionalRole | 'select_keys', string>>
  readonly args: { readonly reply: string; readonly keys: string }
}

// A built-in functional tool: true/false to switch it, or its name and description.
export type BuiltinOption = boolean | { readonly enabled?: boolean; readonly name?: string; readonly description?: string }

export type FailureRule = {
  readonly name?: string // reported as the undelivered reason
  readonly match: (error: unknown) => boolean
  // The run's reply instead of the error; leave out to rethrow.
  readonly reply?: string | ((error: unknown) => string)
}

export type HarnessConfig<C = unknown> = {
  // The first is the primary; the rest are backups, in order.
  readonly connections: readonly [ModelConnection, ...ModelConnection[]]
  readonly tools?: ToolRegistry<C> | readonly Tool<C>[]
  readonly builtins?: Partial<Record<FunctionalRole, BuiltinOption>>
  readonly prompts?: Partial<Prompts>
  readonly loop?: { readonly maxToolCalls?: number; readonly toolChoice?: ToolChoice; readonly finalToolChoice?: ToolChoice }
  // validate: the final reply as it can stand, or null if unusable.
  readonly reply?: { readonly validate?: (text: unknown) => string | null; readonly retries?: number }
  // primary / backup: how failed calls are retried on the first connection / on each backup (a connection's own
  // retry wins). count, backupCount and unavailableWaitMs are the 1.x shorthands they default from.
  readonly retry?: {
    readonly primary?: RetryPolicy
    readonly backup?: RetryPolicy
    readonly count?: number
    readonly backupCount?: number
    readonly unavailableWaitMs?: number
  }
  readonly memory?: { readonly limit?: number }
  // reduce: have the model rewrite the prompt before the loop.
  readonly prompt?: { readonly reduce?: boolean }
  readonly logs?: { readonly modelCalls?: number; readonly networkErrors?: number }
  readonly rateLimiter?: RateLimiter
  readonly store?: Store<HarnessState>
  readonly toolContext?: (signal: AbortSignal) => C | Promise<C>
  // A tool error that aborts the run (after it is recorded) instead of going back to the model.
  readonly isFatalToolError?: (error: unknown) => boolean
  readonly failures?: readonly FailureRule[]
  // Graders of each finished run (types/judge.ts), in order.
  readonly judges?: readonly AnyJudge[]
  readonly events?: Partial<HarnessEvents>
}

export type RunOptions = {
  readonly signal?: AbortSignal
  // Only these data tools for this run (functional tools stay).
  readonly tools?: readonly string[]
  readonly events?: Partial<HarnessEvents>
}
