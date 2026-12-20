import { describe, expect, it, vi } from 'vitest'
import { createHarness, failureStep, slidingWindow, type RateLimiter } from '../src/index.js'
import { DataAccessError, fakeConnection, finish, flaky, reply, call, timeout, unavailable, usageLimit } from './fakes.js'

describe('retries and backup LLM', () => {
  it('retries a timeout, then falls back for the rest of the run', async () => {
    const primary = fakeConnection('primary', [timeout(), timeout(), timeout()])
    const backup = fakeConnection('backup', [reply([call('no_appropriate_tool')]), finish('from backup')])
    const onFallback = vi.fn()
    const harness = createHarness({ connections: [primary.connection, backup.connection], events: { onFallback } })
    expect(await harness.run('q')).toBe('from backup')
    expect(primary.requests).toHaveLength(3)
    expect(backup.requests).toHaveLength(2)
    expect(onFallback).toHaveBeenCalledWith({ from: 'primary', to: 'backup' })
    expect(harness.getState().modelCalls.map(c => [c.connection, c.error])).toEqual([
      ['primary', 'timed out'], ['primary', 'timed out'], ['primary', 'timed out'], ['backup', null], ['backup', null]
    ])
  })

  it('waits out an overloaded provider before retrying', async () => {
    const primary = fakeConnection('p', [unavailable(), finish('ok')])
    const onCooldown = vi.fn()
    const harness = createHarness({ connections: [primary.connection], retry: { unavailableWaitMs: 5 }, events: { onCooldown } })
    expect(await harness.run('q')).toBe('ok')
    expect(onCooldown.mock.calls).toEqual([[true], [false]])
  })

  it('does not retry a fatal error', async () => {
    const primary = fakeConnection('p', [new Error('bad request')])
    const backup = fakeConnection('b', [])
    await expect(createHarness({ connections: [primary.connection, backup.connection] }).run('q')).rejects.toThrow('bad request')
    expect(backup.requests).toHaveLength(0)
  })

  it('setBackup sends every call to the backup and ends a cooldown at once', async () => {
    const primary = fakeConnection('p', [unavailable()])
    const backup = fakeConnection('b', [finish('ok')])
    const harness = createHarness({ connections: [primary.connection, backup.connection], retry: { unavailableWaitMs: 60_000 } })
    const running = harness.run('q', { events: { onCooldown: cooling => cooling && harness.setBackup(true) } })
    expect(await running).toBe('ok')
    expect(primary.requests).toHaveLength(1)
  })

  it('a usage limit locks the rate limiter and fails the run', async () => {
    const limiter: RateLimiter = { waitUntil: () => 0, lock: vi.fn() }
    const onUsageLimit = vi.fn()
    const primary = fakeConnection('p', [usageLimit()], { rateLimited: true })
    await expect(createHarness({ connections: [primary.connection], rateLimiter: limiter, events: { onUsageLimit } }).run('q')).rejects.toThrow('usage limit')
    expect(limiter.lock).toHaveBeenCalled()
    expect(onUsageLimit).toHaveBeenCalled()
  })

  it('waits for room in the rate window', async () => {
    const limiter = slidingWindow({ limit: 1, windowMs: 30 })
    const primary = fakeConnection('p', [finish('a'), finish('b')], { rateLimited: true })
    const harness = createHarness({ connections: [primary.connection], rateLimiter: limiter })
    const started = Date.now()
    await harness.run('1')
    await harness.run('2')
    expect(Date.now() - started).toBeGreaterThanOrEqual(25)
  })

  it('a failure rule turns a fatal tool error into a fixed reply', async () => {
    const tool = flaky([new DataAccessError('db down')])
    const { connection } = fakeConnection('p', [reply([call('flaky')])])
    const onUndelivered = vi.fn()
    const harness = createHarness({
      connections: [connection],
      tools: [tool],
      isFatalToolError: e => e instanceof DataAccessError,
      failures: [{ name: 'data_access', match: e => e instanceof DataAccessError, reply: 'Could not access data' }],
      events: { onUndelivered }
    })
    expect(await harness.run('q')).toBe('Could not access data')
    expect(onUndelivered.mock.calls[0]?.[0].reason).toBe('data_access')
  })

  it("a connection's own error classes reach the caller unchanged", async () => {
    class Busy extends Error {}
    const onUsageLimit = vi.fn()
    const primary = fakeConnection('p', [new Busy('quota')], { classify: e => (e instanceof Busy ? 'usage_limit' : 'fatal') })
    const error = await createHarness({ connections: [primary.connection], events: { onUsageLimit } }).run('q').catch(e => e)
    expect(error).toBeInstanceOf(Busy)
    expect(onUsageLimit).toHaveBeenCalledWith(error)
  })

  it('failureStep is pure', () => {
    const base = { kind: 'timeout' as const, retriesLeft: 0, hasNext: true, aborted: false, locked: false }
    expect(failureStep(base)).toBe('fallback')
    expect(failureStep({ ...base, retriesLeft: 1 })).toBe('retry')
    expect(failureStep({ ...base, locked: true })).toBe('throw')
    expect(failureStep({ ...base, kind: 'fatal' })).toBe('throw')
  })

  it('stops on abort', async () => {
    const controller = new AbortController()
    const { connection } = fakeConnection('p', [() => (controller.abort(), reply([call('no_appropriate_tool')]))])
    await expect(createHarness({ connections: [connection] }).run('q', { signal: controller.signal })).rejects.toThrow()
  })
})
