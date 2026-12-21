// imm_harness_ts: a typed tool-loop harness with pluggable model connections.

export { createHarness, type Harness } from './harness.js'
export { DEFAULT_SETTINGS, resolveRetryPolicies } from './config.js'
export type { Settings } from './controller/env.js'

// model
export { createToolRegistry, type ToolFilter, type ToolRegistry } from './model/tools/registry.js'
export { defineFunctionalTool, defineTool, toolkit, type DefineTool, type KeyedTool, type SchemaTool } from './model/tools/define.js'
export { jsonSchemaArgs } from './schema/json.js'
export { MissingSchemaError } from './schema/registry.js'
export type { ArgsKey, ArgsRegistry } from './schema/index.js'
export { BUILTIN_ENABLED, BUILTIN_NAMES, builtinTools } from './model/tools/builtins.js'
export { toToolSpec } from './model/tools/spec.js'
export { INITIAL_STATE, memoryStore, setBackup } from './model/store.js'
export { clearRun, flattenRun, runKeys, runValues, savePrompt, saveReducedPrompt, saveToolCall, selectToolCall } from './model/run.js'
export { saveExchange } from './model/memory.js'
export { recordModelCall, recordNetworkError } from './model/logs.js'
export type { Reducer } from './model/reducer.js'

// view
export { DEFAULT_PROMPTS, resolvePrompts } from './view/prompts.js'
export { TOOL_MARKUP, validateReply } from './view/reply.js'
export { aiMessage, freshContext, humanMessage, systemMessage, toolMessage } from './view/messages.js'

// controller (pure decisions, for custom loops and tests)
export { applyLimit, finishedReply, pickAction, type LoopAction } from './controller/decide.js'
export { failureStep, type CallState, type FailureStep } from './controller/call/decide.js'
export { toCallKey } from './controller/toolCalls.js'

// connections
export { classifyError, isModelError, ModelError } from './connections/errors.js'
export { defaultResponseKind, httpConnection, type FailedResponse, type HttpConnectionOptions, type TaggedError } from './connections/http.js'
export { slidingWindow, slotsFreeAt, type SlidingWindowOptions } from './connections/slidingWindow.js'
export { httpJudge, type HttpJudgeOptions } from './connections/judge.js'

// judges
export { defineJudge } from './model/judge.js'
export { awaits, judgeStep, type JudgeStep } from './controller/judge.js'

export type * from './types/index.js'
