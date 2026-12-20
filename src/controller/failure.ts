// Failures the harness handles itself: a matching rule's fixed reply, or a usage limit that locks the rate limiter.
// Anything else is rethrown.

import type { FailureRule } from '../types/config.js'
import { isModelError } from '../connections/errors.js'
import type { RunEnv } from './env.js'

export type Failure = { readonly kind: 'rule'; readonly rule: FailureRule } | { readonly kind: 'usage_limit' } | { readonly kind: 'other' }

export function failureOf(error: unknown, rules: readonly FailureRule[]): Failure {
  const rule = rules.find(({ match }) => match(error))
  if (rule) return { kind: 'rule', rule }
  if (isModelError(error, 'usage_limit')) return { kind: 'usage_limit' }
  return { kind: 'other' }
}

export const failureReason = (failure: Failure) => (failure.kind === 'rule' ? (failure.rule.name ?? 'handled') : failure.kind)

// The run's reply for a handled failure; anything else is rethrown.
export function handleFailure(error: unknown, failure: Failure, env: RunEnv): string {
  switch (failure.kind) {
    case 'rule': {
      const { reply } = failure.rule
      if (reply === undefined) throw error
      return typeof reply === 'function' ? reply(error) : reply
    }
    case 'usage_limit':
      env.rateLimiter?.lock?.(Date.now())
      env.events.onUsageLimit(error)
      throw error
    case 'other':
      throw error
  }
}
