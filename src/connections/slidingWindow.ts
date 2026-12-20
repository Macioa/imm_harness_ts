// An in-memory RateLimiter: at most `limit` calls per `windowMs`. Once full, a call waits until `freeSlots` slots
// are free. lock() holds every call for `lockMs`. For a shared window (several clients), implement RateLimiter
// over your own store instead.

import type { RateLimiter } from '../types/connection.js'

export type SlidingWindowOptions = { readonly limit: number; readonly windowMs: number; readonly freeSlots?: number; readonly lockMs?: number }

// When `freeSlots` slots will be free among these expiries (sorted), or 0 if the window isn't full.
export function slotsFreeAt(expiries: readonly number[], limit: number, freeSlots: number): number {
  if (expiries.length < limit) return 0
  return expiries[expiries.length - limit + freeSlots - 1] ?? 0
}

export function slidingWindow({ limit, windowMs, freeSlots = 1, lockMs = 0 }: SlidingWindowOptions): RateLimiter {
  let sentAt: number[] = []
  let lockedUntil = 0
  const active = (now: number) => (sentAt = sentAt.filter(at => at + windowMs > now))
  return {
    waitUntil: now => Math.max(slotsFreeAt(active(now).map(at => at + windowMs), limit, freeSlots), lockedUntil > now ? lockedUntil : 0),
    record: now => void sentAt.push(now),
    isLocked: now => lockedUntil > now,
    lock: now => void (lockedUntil = now + lockMs)
  }
}
