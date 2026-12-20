// Run state reducers and selectors: the prompt and every tool result keyed `tool(args)`.

import type { HarnessState, RunState, ToolCallRecord } from '../types/state.js'
import type { Reducer } from './reducer.js'

export const EMPTY_RUN: RunState = { prompt: { original: null, reduced: null }, toolCalls: {} }

const updateRun = (change: (run: RunState) => RunState): Reducer<HarnessState> => state => ({ ...state, run: change(state.run) })

export const clearRun = (): Reducer<HarnessState> => updateRun(() => EMPTY_RUN)

export const savePrompt = (original: string): Reducer<HarnessState> =>
  updateRun(run => ({ ...run, prompt: { ...run.prompt, original } }))

export const saveReducedPrompt = (reduced: string): Reducer<HarnessState> =>
  updateRun(run => ({ ...run, prompt: { ...run.prompt, reduced } }))

// A retry replaces the earlier record.
export const saveToolCall = (key: string, record: ToolCallRecord): Reducer<HarnessState> =>
  updateRun(run => ({ ...run, toolCalls: { ...run.toolCalls, [key]: record } }))

export const selectToolCall = (state: HarnessState, key: string): ToolCallRecord | undefined => state.run.toolCalls[key]

// The run as flat keys: prompt.original, prompt.reduced, toolCalls.<tool(args)>.
export const flattenRun = ({ prompt, toolCalls }: RunState): Readonly<Record<string, unknown>> => ({
  'prompt.original': prompt.original,
  'prompt.reduced': prompt.reduced,
  ...Object.fromEntries(Object.entries(toolCalls).map(([key, record]) => [`toolCalls.${key}`, record]))
})

export const runKeys = (run: RunState): readonly string[] => Object.keys(flattenRun(run))

export const runValues = (run: RunState, keys: readonly string[]): Readonly<Record<string, unknown>> => {
  const flat = flattenRun(run)
  return Object.fromEntries(keys.filter(key => key in flat).map(key => [key, flat[key]]))
}
