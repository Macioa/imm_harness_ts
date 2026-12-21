// A run's environment: the resolved config, the store, the run's signal and events. Read-only; state changes go
// through env.store, and the call state is threaded through return values.

import type { FailureRule, Prompts } from '../types/config.js'
import type { ModelConnection, RateLimiter, ResolvedRetryPolicy } from '../types/connection.js'
import type { AnyJudge } from '../types/judge.js'
import type { ReportNetworkError } from '../types/errors.js'
import type { HarnessEvents } from '../types/events.js'
import type { ToolChoice } from '../types/messages.js'
import type { HarnessState, Store } from '../types/state.js'
import type { ToolRegistry } from '../model/tools/registry.js'

export type Settings = {
  readonly maxToolCalls: number
  readonly toolChoice: ToolChoice
  readonly finalToolChoice: ToolChoice
  readonly replyRetries: number
  // 1.x shorthands; resolveRetryPolicies turns them into each connection's policy.
  readonly retries: number
  readonly backupRetries: number
  readonly unavailableWaitMs: number
  readonly memoryLimit: number
  readonly reducePrompt: boolean
  readonly modelCallLog: number
  readonly networkErrorLog: number
}

export type RunEnv<C = unknown> = {
  readonly connections: readonly ModelConnection[]
  // By connection index.
  readonly retryPolicies: readonly ResolvedRetryPolicy[]
  readonly judges: readonly AnyJudge[]
  readonly registry: ToolRegistry<C>
  readonly prompts: Prompts
  readonly settings: Settings
  readonly validateReply: (text: unknown) => string | null
  readonly rateLimiter: RateLimiter | undefined
  readonly store: Store<HarnessState>
  readonly toolContext: (signal: AbortSignal) => C | Promise<C>
  readonly isFatalToolError: (error: unknown) => boolean
  readonly failures: readonly FailureRule[]
  readonly events: HarnessEvents
  readonly signal: AbortSignal
  readonly reportNetworkError: ReportNetworkError
}
