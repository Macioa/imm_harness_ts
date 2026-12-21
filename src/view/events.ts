// Events with every handler present; later sources add to earlier ones rather than replace them.

import type { HarnessEvents } from '../types/events.js'

const NAMES = ['onCooldown', 'onFallback', 'onModelCall', 'onNetworkError', 'onToolCall', 'onUsageLimit', 'onComplete', 'onVerdict', 'onUndelivered'] as const

export function mergeEvents(...sources: (Partial<HarnessEvents> | undefined)[]): HarnessEvents {
  const pick = <K extends keyof HarnessEvents>(name: K) => {
    const handlers = sources.map(source => source?.[name]).filter(Boolean) as ((arg: unknown) => void)[]
    return ((arg: unknown) => handlers.forEach(handler => handler(arg))) as HarnessEvents[K]
  }
  return Object.fromEntries(NAMES.map(name => [name, pick(name)])) as HarnessEvents
}
