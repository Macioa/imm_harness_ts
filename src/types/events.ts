// What the harness tells its caller. Every event is optional.

import type { NetworkErrorRecord } from './errors.js'
import type { HarnessState, ModelCallRecord, ToolCallRecord } from './state.js'

export type HarnessEvents = {
  // A cooldown wait (full rate window or overloaded provider) started or ended.
  onCooldown(cooling: boolean): void
  // The run moved to the next connection.
  onFallback(change: { from: string; to: string }): void
  onModelCall(record: ModelCallRecord): void
  onNetworkError(record: NetworkErrorRecord): void
  onToolCall(call: { key: string; record: ToolCallRecord }): void
  onUsageLimit(error: unknown): void
  onComplete(run: { prompt: string; reply: string; state: HarnessState }): void
  // A judge's verdict, as its output. attempt: which answer it graded (0 for the first).
  onVerdict(verdict: { judge: string; output: unknown; passed: boolean; attempt: number }): void
  // A run that produced no reply: empty, a handled failure, or an error.
  onUndelivered(run: { prompt: string; reason: string; error?: unknown }): void
}
