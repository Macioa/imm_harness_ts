import { describe, expect, it, vi } from 'vitest'
import { httpConnection, isModelError } from '../src/index.js'
import { reply } from './fakes.js'

const respond = (status: number, body: unknown) => vi.fn(async () => new Response(typeof body === 'string' ? body : JSON.stringify(body), { status }))

const opts = () => ({ signal: new AbortController().signal, reportNetworkError: vi.fn() })

describe('httpConnection', () => {
  it('posts the request with its body extras and parses the reply', async () => {
    const fetch = respond(200, reply([], 'hi'))
    const conn = httpConnection({ name: 'g', url: '/api', body: { provider: 'g' }, headers: () => ({ Authorization: 'Bearer t' }), fetch })
    expect((await conn.call({ messages: [] }, opts())).text).toBe('hi')
    const [, init] = fetch.mock.calls[0] as unknown as [string, RequestInit]
    expect(JSON.parse(init.body as string)).toEqual({ messages: [], provider: 'g' })
  })

  it.each([
    [429, {}, true, 'usage_limit'],
    [429, {}, false, 'rate_limited'],
    [503, {}, false, 'unavailable'],
    [504, 'gateway', false, 'timeout'],
    [500, { error: 'x', source: 'g', timeout: true }, false, 'timeout'],
    [500, { error: 'x', source: 'g' }, false, 'fatal']
  ])('%i %j rateLimited=%s is %s', async (status, body, rateLimited, kind) => {
    const o = opts()
    const conn = httpConnection({ name: 'g', url: '/api', rateLimited, fetch: respond(status, body) })
    const error = await conn.call({ messages: [] }, o).catch(e => e)
    expect(isModelError(error, kind as never)).toBe(true)
    expect(o.reportNetworkError).toHaveBeenCalled()
  })

  it('a custom classifyResponse wins', async () => {
    const conn = httpConnection({ name: 'g', url: '/api', fetch: respond(502, ''), classifyResponse: ({ status }) => (status === 502 ? 'timeout' : undefined) })
    expect(isModelError(await conn.call({ messages: [] }, opts()).catch(e => e), 'timeout')).toBe(true)
  })
})
