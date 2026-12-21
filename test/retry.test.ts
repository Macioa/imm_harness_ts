import { describe, expect, it, vi } from 'vitest'
import { createHarness, ModelError, resolveRetryPolicies } from '../src/index.js'
import { fakeConnection, finish, timeout } from './fakes.js'

const rateLimited = () => new ModelError('rate_limited', 'busy upstream')

describe('retry policies', () => {
  it('the backup retries a rate limit with its own cooldown', async () => {
    const primary = fakeConnection('p', [new ModelError('unavailable', 'down')])
    const backup = fakeConnection('b', [rateLimited(), rateLimited(), finish('ok')])
    const cooldowns: number[] = []
    const harness = createHarness({
      connections: [primary.connection, backup.connection],
      retry: { primary: { retries: 0 }, backup: { retries: 2, cooldownMs: ({ attempt }) => (cooldowns.push(attempt), 1) } }
    })
    expect(await harness.run('q')).toBe('ok')
    expect(backup.requests).toHaveLength(3)
    expect(cooldowns).toEqual([1, 2])
  })

  it("a connection's own policy wins over the config's", async () => {
    const backup = fakeConnection('b', [rateLimited(), finish('ok')], { retry: { retries: 1, cooldownMs: 0 } })
    const primary = fakeConnection('p', [timeout()])
    const harness = createHarness({ connections: [primary.connection, backup.connection], retry: { count: 0, backup: { retries: 0 } } })
    expect(await harness.run('q')).toBe('ok')
  })

  it('on limits the retried kinds', async () => {
    const primary = fakeConnection('p', [timeout(), finish('never')])
    const harness = createHarness({ connections: [primary.connection], retry: { primary: { retries: 3, on: ['unavailable'] } } })
    await expect(harness.run('q')).rejects.toThrow('timed out')
    expect(primary.requests).toHaveLength(1)
  })

  it('a rate limit runs out of retries, then throws', async () => {
    const primary = fakeConnection('p', [rateLimited(), rateLimited()])
    const onCooldown = vi.fn()
    const harness = createHarness({ connections: [primary.connection], retry: { primary: { retries: 1, cooldownMs: 1 } }, events: { onCooldown } })
    await expect(harness.run('q')).rejects.toThrow('busy upstream')
    expect(onCooldown).toHaveBeenCalledWith(true)
  })

  it("a backup's cooldown is waited out even while the backup is chosen", async () => {
    const backup = fakeConnection('b', [rateLimited(), finish('ok')])
    const harness = createHarness({ connections: [fakeConnection('p', []).connection, backup.connection], retry: { backup: { retries: 1, cooldownMs: 30 } } })
    harness.setBackup(true)
    const started = Date.now()
    expect(await harness.run('q')).toBe('ok')
    expect(Date.now() - started).toBeGreaterThanOrEqual(25)
  })

  it('resolves the 1.x shorthands as before', () => {
    const [p, b] = resolveRetryPolicies({ connections: [fakeConnection('p', []).connection, fakeConnection('b', []).connection], retry: { count: 4, unavailableWaitMs: 7 } })
    expect([p!.retries, b!.retries]).toEqual([4, 0])
    expect(p!.cooldownMs({ attempt: 1, kind: 'timeout', error: null, connection: 'p' })).toBe(0)
    expect(p!.cooldownMs({ attempt: 1, kind: 'unavailable', error: null, connection: 'p' })).toBe(7)
    expect([...p!.on]).toEqual(['timeout', 'unavailable', 'rate_limited'])
  })
})
