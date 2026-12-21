// createHarness: resolves the config once, then builds a run environment per run.

import type { HarnessConfig, RunOptions } from './types/config.js'
import type { ReportNetworkError } from './types/errors.js'
import type { HarnessEvents } from './types/events.js'
import type { HarnessState, Store } from './types/state.js'
import type { ToolRegistry } from './model/tools/registry.js'
import { recordNetworkError, toNetworkErrorRecord } from './model/logs.js'
import { memoryStore, setBackup } from './model/store.js'
import { mergeEvents } from './view/events.js'
import { validateReply } from './view/reply.js'
import type { RunEnv } from './controller/env.js'
import { runHarness } from './controller/run.js'
import { resolvePrompts, resolveRegistry, resolveRetryPolicies, resolveSettings } from './config.js'

export type Harness<C = unknown> = {
  run(prompt: string, options?: RunOptions): Promise<string>
  // Sends every call to the first backup; ends any cooldown wait at once.
  setBackup(on: boolean): void
  getState(): HarnessState
  subscribe(listener: () => void): () => void
  readonly registry: ToolRegistry<C>
  readonly store: Store<HarnessState>
}

export function createHarness<C = unknown>(config: HarnessConfig<C>): Harness<C> {
  if (!config.connections.length) throw new Error('createHarness: at least one connection is required')
  const prompts = resolvePrompts(config.prompts)
  const settings = resolveSettings(config as HarnessConfig<never>)
  const retryPolicies = resolveRetryPolicies(config as HarnessConfig<never>)
  const registry = resolveRegistry(config.tools, prompts, config.builtins)
  const store = config.store ?? memoryStore()
  const toolContext = config.toolContext ?? (() => undefined as C)

  const reporter = (events: HarnessEvents): ReportNetworkError => report => {
    const record = toNetworkErrorRecord(report, Date.now())
    store.update(recordNetworkError(record, settings.networkErrorLog))
    events.onNetworkError(record)
  }

  const envFor = ({ signal = new AbortController().signal, tools, events }: RunOptions): RunEnv<C> => {
    const merged = mergeEvents(config.events, events)
    return {
      connections: config.connections,
      retryPolicies,
      judges: config.judges ?? [],
      registry: tools ? registry.only(tools) : registry,
      prompts,
      settings,
      validateReply: config.reply?.validate ?? validateReply,
      rateLimiter: config.rateLimiter,
      store,
      toolContext,
      isFatalToolError: config.isFatalToolError ?? (() => false),
      failures: config.failures ?? [],
      events: merged,
      signal,
      reportNetworkError: reporter(merged)
    }
  }

  return {
    run: (prompt, options = {}) => runHarness(prompt, envFor(options) as RunEnv),
    setBackup: on => store.update(setBackup(on)),
    getState: store.get,
    subscribe: store.subscribe,
    registry,
    store
  }
}
