// Config resolution: every default in one place, as plain data.

import type { HarnessConfig } from './types/config.js'
import type { ErrorKind, ResolvedRetryPolicy, RetryAttempt, RetryPolicy } from './types/index.js'
import { RETRYABLE } from './connections/errors.js'
import type { Settings } from './controller/env.js'
import { builtinTools } from './model/tools/builtins.js'
import { createToolRegistry, isToolRegistry, type ToolRegistry } from './model/tools/registry.js'
import { resolvePrompts } from './view/prompts.js'
import type { Prompts } from './types/config.js'

export const DEFAULT_SETTINGS: Settings = {
  maxToolCalls: 9,
  toolChoice: 'any',
  finalToolChoice: 'none',
  replyRetries: 1,
  retries: 2,
  backupRetries: 0,
  unavailableWaitMs: 30_000,
  memoryLimit: 3,
  reducePrompt: false,
  modelCallLog: 100,
  networkErrorLog: 100
}

export function resolveSettings({ loop = {}, reply = {}, retry = {}, memory = {}, prompt = {}, logs = {} }: HarnessConfig<never>): Settings {
  const d = DEFAULT_SETTINGS
  return {
    maxToolCalls: loop.maxToolCalls ?? d.maxToolCalls,
    toolChoice: loop.toolChoice ?? d.toolChoice,
    finalToolChoice: loop.finalToolChoice ?? d.finalToolChoice,
    replyRetries: reply.retries ?? d.replyRetries,
    retries: retry.count ?? d.retries,
    backupRetries: retry.backupCount ?? d.backupRetries,
    unavailableWaitMs: retry.unavailableWaitMs ?? d.unavailableWaitMs,
    memoryLimit: memory.limit ?? d.memoryLimit,
    reducePrompt: prompt.reduce ?? d.reducePrompt,
    modelCallLog: logs.modelCalls ?? d.modelCallLog,
    networkErrorLog: logs.networkErrors ?? d.networkErrorLog
  }
}

// The caller's tools plus the enabled built-ins, unless the caller already registered a tool with that role.
export function resolveRegistry<C>(tools: HarnessConfig<C>['tools'] = [], prompts: Prompts, builtins: HarnessConfig<C>['builtins']): ToolRegistry<C> {
  const registry = isToolRegistry(tools) ? tools : createToolRegistry<C>(tools)
  const missing = builtinTools(prompts, builtins).filter(({ role }) => !registry.tools.some(t => t.kind === 'functional' && t.role === role))
  return assertSchemas(registry.register(...missing))
}

// Reads every tool's schema and description now, so a missing generated schema fails at startup, not mid-run.
function assertSchemas<C>(registry: ToolRegistry<C>): ToolRegistry<C> {
  for (const tool of registry.list()) void [tool.args.jsonSchema, tool.description]
  return registry
}

export { resolvePrompts }

// Each connection's retry policy: its own, else the config's primary (first) or backup (the rest), over the 1.x
// shorthands. The default wait: none after a timeout, unavailableWaitMs after anything else.
export function resolveRetryPolicies({ connections, retry = {} }: HarnessConfig<never>): readonly ResolvedRetryPolicy[] {
  const settings = resolveSettings({ connections, retry })
  const wait = ({ kind }: RetryAttempt) => (kind === 'timeout' ? 0 : settings.unavailableWaitMs)
  return connections.map((connection, index) => {
    const primary = index === 0
    const policy: RetryPolicy = connection.retry ?? (primary ? retry.primary : retry.backup) ?? {}
    const cooldownMs = policy.cooldownMs ?? wait
    return {
      retries: policy.retries ?? (primary ? settings.retries : settings.backupRetries),
      cooldownMs: typeof cooldownMs === 'number' ? () => cooldownMs : cooldownMs,
      on: new Set<ErrorKind>(policy.on ?? RETRYABLE)
    }
  })
}
